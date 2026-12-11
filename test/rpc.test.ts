import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, it } from "node:test";
import {
	configuredHostRoot,
	HOST_ROOT,
	IsolatedPi,
	PACK_ROOT,
	SKILL_NAMES,
} from "./helpers/rpc.ts";

const GENERIC_ROLES = [
	"adversarial-reviewer",
	"planner",
	"reviewer",
	"scout",
	"visual-tester",
	"worker",
];
const RETIRED_COMMANDS = ["iterate", "btw", "btw-close"];
const LEGACY_CONFIG = JSON.stringify({
	status: { enabled: true },
	roles: { bundled: false },
});

type CommandInfo = { name: string; path: string };

async function commands(pi: IsolatedPi): Promise<CommandInfo[]> {
	const response = await pi.request({ type: "get_commands" });
	assert.equal(response.success, true);
	// SAFETY: get_commands responses carry data.commands per the Pi 1.0.3 RPC docs.
	const data = response.data as {
		commands: Array<{ name: string; sourceInfo: { path: string } }>;
	};
	return data.commands.map(({ name, sourceInfo }) => ({
		name,
		path: sourceInfo.path,
	}));
}

async function listedRoles(pi: IsolatedPi): Promise<string> {
	await pi.request({ type: "prompt", message: "/test-arm-subagents-list" });
	const from = pi.records.length;
	await pi.request({ type: "prompt", message: "list roles" });
	const end = await pi.waitFor(
		(record) =>
			record.type === "tool_execution_end" &&
			record.toolName === "subagents_list",
		from,
	);
	await pi.waitFor((record) => record.type === "agent_settled", from);
	// SAFETY: tool_execution_end records carry the tool result content blocks.
	const result = end.result as { content: Array<{ text?: string }> };
	return result.content.map((part) => part.text ?? "").join("");
}

/** Role lines from subagents_list, e.g. "scout (package:pi-herdr-roles)". */
function roleLines(listing: string): string[] {
	return [...listing.matchAll(/^• (\S+ \([^)]+\))/gm)]
		.map((match) => match[1])
		.toSorted();
}

const OWN_COMMANDS = ["poteto-mode", "setup-pstack"];

describe("installed pack without pi-herdr-agents", () => {
	it("registers only its two commands and its skills, without host diagnostics", async () => {
		const pi = new IsolatedPi({ packages: [PACK_ROOT] });
		try {
			const owned = (await commands(pi)).filter(
				(command) =>
					command.path.startsWith(`${PACK_ROOT}/`) &&
					!command.path.includes("/test/fixtures/"),
			);
			assert.deepEqual(owned.map(({ name }) => name).toSorted(), [
				...OWN_COMMANDS,
				...SKILL_NAMES.map((name) => `skill:${name}`),
			]);
			assert.equal(pi.stderr, "");
		} finally {
			await pi.close();
		}
	});
});

describe("explicit-only pstack skills in a real Pi", () => {
	const EXPLICIT = ["tdd", "teach"];
	const skillPath = (name: string) =>
		join(PACK_ROOT, "skills/pstack", name, "SKILL.md");

	it("lists /skill:tdd and /skill:teach once each, expands them, and keeps them out of the model's list", async () => {
		const pi = new IsolatedPi({ packages: [PACK_ROOT] });
		try {
			const listed = await commands(pi);
			for (const name of EXPLICIT)
				assert.deepEqual(
					listed
						.filter((command) => command.name === `skill:${name}`)
						.map(({ path }) => path),
					[skillPath(name)],
					name,
				);
			assert.equal(pi.stderr, "");

			for (const name of EXPLICIT) {
				await pi.prompt(`/skill:${name} the scratch request`);
				const request = pi.requests().at(-1);
				assert.ok(request, name);
				assert.doesNotMatch(
					request.systemPrompt,
					new RegExp(`<name>${name}</name>`),
				);
				const body = readFileSync(skillPath(name), "utf8")
					.replace(/^---\n[\s\S]*?\n---\n/, "")
					.trim();
				assert.equal(
					request.user,
					`<skill name="${name}" location="${skillPath(name)}">\nReferences are relative to ${join(PACK_ROOT, "skills/pstack", name)}.\n\n${body}\n</skill>\n\nthe scratch request`,
					name,
				);
			}
			assert.equal(pi.stderr, "");
		} finally {
			await pi.close();
		}
	});
});

const hostRoot = HOST_ROOT;
const legacyHostRoot = configuredHostRoot("PI_HERDR_AGENTS_LEGACY_HOST");
const rolesPack = process.env.PI_HERDR_ROLES_PACK
	? resolve(process.env.PI_HERDR_ROLES_PACK)
	: undefined;

function assertNoCommandCollisions(listed: CommandInfo[]) {
	const names = listed.map((command) => command.name);
	assert.equal(new Set(names).size, names.length, "duplicate commands");
	assert.equal(
		names.some((name) => /:\d+$/.test(name)),
		false,
		"no Pi duplicate-command suffixes",
	);
	for (const retired of RETIRED_COMMANDS)
		assert.equal(names.includes(retired), false, `retired /${retired}`);
	assert.deepEqual(
		listed
			.filter((command) =>
				command.path.startsWith(`${PACK_ROOT}/pi-extension/`),
			)
			.map(({ name }) => name)
			.toSorted(),
		OWN_COMMANDS,
		"pstack registers exactly its two commands",
	);
}

// Role-free expectations always apply to PI_HERDR_AGENTS_HOST; a legacy host
// must fail here rather than loosen them. Legacy characterization is opt-in below.
describe("installed pack with a real role-free pi-herdr-agents host", () => {
	it("lists no roles, since pstack contributes none, with no collisions or retired commands", async () => {
		const pi = new IsolatedPi({ packages: [PACK_ROOT, hostRoot] });
		try {
			const listing = await listedRoles(pi);
			assert.deepEqual(roleLines(listing), [], listing);
			assert.match(listing, /^Supervision: /m, "the host listed its catalog");
			assert.doesNotMatch(listing, /^!/m, "no role diagnostics expected");
			const listed = await commands(pi);
			assertNoCommandCollisions(listed);
			assert.equal(
				listed.some((command) => /^plan(:\d+)?$/.test(command.name)),
				false,
				"a role-free host registers no /plan",
			);
		} finally {
			await pi.close();
		}
	});

	for (const choice of ["Yes, save", "No, keep current"])
		it(`saves /setup-pstack models and thinking only when the host's RPC dialog answers "${choice}"`, async () => {
			const config = `${JSON.stringify({
				status: { enabled: false },
				keep: { me: true },
				models: { tasks: { coding: ["faux/faux-1"] } },
			})}\n`;
			const revision = `sha256:${createHash("sha256").update(config).digest("hex")}`;
			const pi = new IsolatedPi({
				packages: [PACK_ROOT, hostRoot],
				herdrAgentsConfig: config,
			});
			const path = join(pi.agentDir, "herdr-agents", "config.json");
			const write = {
				tasks: { coding: ["faux/faux-1"], review: ["faux/faux-2"] },
				tasksThinking: { coding: "medium", review: "medium" },
				tasksMeta: {
					generatedAt: "2026-11-12T00:00:00.000Z",
					method: "registry-only",
				},
				basis: { kind: "registry-only" },
				expectedConfigRevision: revision,
			};
			try {
				await pi.prompt(
					`/test-arm-tool subagents_write_task_models ${JSON.stringify(write)}`,
				);
				const from = pi.records.length;
				pi.send({ type: "prompt", message: "/setup-pstack small" });
				const dialog = await pi.waitFor(
					(record) =>
						record.type === "extension_ui_request" &&
						record.method === "select",
					from,
				);
				assert.match(String(dialog.title), /^Approve task model preferences\n/);
				assert.match(
					String(dialog.title),
					/review: null \/ null -> \["faux\/faux-2"\] \/ "medium"/,
				);
				assert.deepEqual(dialog.options, ["No, keep current", "Yes, save"]);
				const brief = pi.requests().at(-1)?.user ?? "";
				assert.ok(
					brief.includes(`expectedConfigRevision: "${revision}"`),
					"the model saw the revision it submitted",
				);
				assert.equal(
					readFileSync(path, "utf8"),
					config,
					"nothing written before approval",
				);
				pi.send({
					type: "extension_ui_response",
					id: dialog.id,
					value: choice,
				});
				const end = await pi.waitFor(
					(record) =>
						record.type === "tool_execution_end" &&
						record.toolName === "subagents_write_task_models",
					from,
				);
				await pi.waitFor((record) => record.type === "agent_settled", from);
				assert.equal(
					pi.records
						.slice(from)
						.filter(
							(record) =>
								record.type === "extension_ui_request" &&
								(record.method === "select" || record.method === "confirm"),
						).length,
					1,
					"one approval dialog, the host's",
				);
				if (choice === "Yes, save") {
					assert.equal(end.isError, false, JSON.stringify(end.result));
					const saved = JSON.parse(readFileSync(path, "utf8"));
					assert.deepEqual(saved.models.tasks, write.tasks);
					assert.deepEqual(saved.models.tasksThinking, write.tasksThinking);
					assert.deepEqual(saved.keep, { me: true });
				} else {
					assert.equal(end.isError, true);
					assert.equal(readFileSync(path, "utf8"), config);
				}
			} finally {
				await pi.close();
			}
		});

	it("coexists with pi-herdr-roles without role or command collisions", {
		skip:
			rolesPack === undefined &&
			"set PI_HERDR_ROLES_PACK=<pi-herdr-roles package root> as well",
	}, async () => {
		const pi = new IsolatedPi({
			packages: [PACK_ROOT, rolesPack ?? "", hostRoot],
		});
		try {
			const listing = await listedRoles(pi);
			assert.deepEqual(
				roleLines(listing),
				GENERIC_ROLES.map((role) => `${role} (package:pi-herdr-roles)`),
				listing,
			);
			assert.doesNotMatch(listing, /^!/m, "no role diagnostics expected");
			const listed = await commands(pi);
			assertNoCommandCollisions(listed);
			assert.deepEqual(
				listed
					.filter((command) => /^plan(:\d+)?$/.test(command.name))
					.map(({ name, path }) => ({ name, path })),
				[
					{
						name: "plan",
						path: join(rolesPack ?? "", "extensions", "index.ts"),
					},
				],
			);
		} finally {
			await pi.close();
		}
	});
});

// Explicit opt-in only: never inferred from a host's directory layout.
describe("legacy bundled host characterization", {
	skip:
		legacyHostRoot === undefined &&
		"set PI_HERDR_AGENTS_LEGACY_HOST=<pre-extraction host root> to characterize legacy hosts",
}, () => {
	it("keeps the host's own bundled roles; pstack adds no role or collision diagnostic", async () => {
		const pi = new IsolatedPi({ packages: [PACK_ROOT, legacyHostRoot ?? ""] });
		try {
			const listing = await listedRoles(pi);
			assert.deepEqual(
				roleLines(listing),
				[...GENERIC_ROLES, "poteto"]
					.toSorted()
					.map((role) => `${role} (package)`),
				listing,
			);
			assert.doesNotMatch(listing, /^!/m, "no role diagnostics expected");
			assert.doesNotMatch(listing, /pi-herdr-pstack/);
		} finally {
			await pi.close();
		}
	});

	it("with roles.bundled:false, lists no roles because pstack contributes none", async () => {
		const pi = new IsolatedPi({
			packages: [PACK_ROOT, legacyHostRoot ?? ""],
			herdrAgentsConfig: LEGACY_CONFIG,
		});
		try {
			const listing = await listedRoles(pi);
			assert.deepEqual(roleLines(listing), [], listing);
			assert.doesNotMatch(listing, /^!/m);
		} finally {
			await pi.close();
		}
	});
});
