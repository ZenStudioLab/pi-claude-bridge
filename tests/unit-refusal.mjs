/**
 * Claude Code's refusal messages → a pi notice. Shapes follow SDKModelRefusalFallbackMessage
 * and SDKModelRefusalNoFallbackMessage in the bundled SDK's sdk.d.ts (0.3.354).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { QueryContext } from "../src/query-state.js";

const { __test } = await import("../src/index.js");

const fixtureModel = {
	api: "anthropic-messages", provider: "anthropic", id: "claude-sonnet-5-6",
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};

async function noticesFor(messages, { streamOpen = true } = {}) {
	const c = new QueryContext();
	if (streamOpen) {
		c.currentPiStream = { push: () => {}, end: () => {} };
		c.resetTurnState(fixtureModel);
	}
	async function* stream() { for (const m of messages) yield m; }
	const notices = [];
	__test.setPiUI({ notify: (message, level) => notices.push({ message, level }) });
	try {
		await __test.consumeQuery(stream(), new Map(), fixtureModel, () => false, c);
	} finally {
		__test.setPiUI(null);
	}
	return notices;
}

const base = { type: "system", request_id: "req_1", uuid: "u1", session_id: "s1", content: "" };
const init = { type: "system", subtype: "init", session_id: "s1" };

describe("consumeQuery: safety refusals", () => {
	const cases = [
		{
			name: "a session fallback names both models and the category",
			message: { ...base, subtype: "model_refusal_fallback", trigger: "refusal", direction: "retry", scope: "session", original_model: "claude-sonnet-5-6", fallback_model: "claude-sonnet-5-5", api_refusal_category: "cyber" },
			expected: "Claude Code: an automated safety check (cyber) stopped claude-sonnet-5-6's reply. It was retried on claude-sonnet-5-5 and it answers the rest of this Claude Code session. Text shown before the retry came from the stopped reply.",
		},
		{
			name: "a local fallback covers only that response",
			message: { ...base, subtype: "model_refusal_fallback", trigger: "refusal", direction: "retry", scope: "local", original_model: "claude-opus-5-6", fallback_model: "claude-opus-5-5", api_refusal_category: null },
			expected: "Claude Code: an automated safety check stopped claude-opus-5-6's reply. It was retried on claude-opus-5-5 for that one response only. Text shown before the retry came from the stopped reply.",
		},
		{
			name: "a refusal with no fallback says nothing replaced it",
			message: { ...base, subtype: "model_refusal_no_fallback", original_model: "claude-sonnet-5-6", api_refusal_category: "reasoning_extraction" },
			expected: "Claude Code: an automated safety check (reasoning_extraction) stopped claude-sonnet-5-6's reply, and no fallback model ran.",
		},
	];

	for (const { name, message, expected } of cases) {
		it(name, async () => {
			assert.deepEqual(await noticesFor([init, message]), [{ message: expected, level: "warning" }]);
		});
	}

	it("still notifies after the turn's stream has ended", async () => {
		const notices = await noticesFor([cases[2].message], { streamOpen: false });
		assert.deepEqual(notices.map((n) => n.message), [cases[2].expected]);
	});
});
