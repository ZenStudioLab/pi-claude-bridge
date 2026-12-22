/**
 * Claude Code's refusal messages → one line for the pi user.
 *
 * When a safety classifier stops a reply (`stop_reason: "refusal"`), Claude Code
 * either retries it once on a fallback model (`model_refusal_fallback`) or ends
 * the turn (`model_refusal_no_fallback`). Both arrive as `system` messages that
 * pi otherwise never sees, so after a fallback pi keeps naming the model it asked
 * for while another one answered, and a plain refusal looks like an empty reply.
 */

type RefusalMessage = {
	type?: string;
	subtype?: string;
	scope?: "session" | "local";
	original_model?: string;
	fallback_model?: string;
	api_refusal_category?: string | null;
};

function checkName(category: string | null | undefined): string {
	return category ? `an automated safety check (${category})` : "an automated safety check";
}

export function refusalNotice(message: RefusalMessage): string | undefined {
	if (message.type !== "system") return undefined;
	const original = message.original_model ?? "the model";
	if (message.subtype === "model_refusal_fallback") {
		// scope "session", or absent on older CLIs, swaps the model for the rest of the session.
		const who = message.scope === "local"
			? "for that one response only"
			: "and it answers the rest of this Claude Code session";
		return `Claude Code: ${checkName(message.api_refusal_category)} stopped ${original}'s reply. `
			+ `It was retried on ${message.fallback_model ?? "a fallback model"} ${who}. `
			+ "Text shown before the retry came from the stopped reply.";
	}
	if (message.subtype === "model_refusal_no_fallback") {
		return `Claude Code: ${checkName(message.api_refusal_category)} stopped ${original}'s reply, and no fallback model ran.`;
	}
	return undefined;
}
