import React from "react";
import type {
  ChatMessageItem,
  ChatMessageMention,
  ChatMessageReaction,
  StakeholderMember,
} from "../components/chat/types";

export type ChatFormatType =
  | "bold"
  | "italic"
  | "strikethrough"
  | "monospace"
  | "numbered"
  | "bulleted"
  | "quote";

export interface TextSelectionRange {
  start: number;
  end: number;
}

const JOB_TAGS = [
  "transaction",
  "portfolioReview",
  "otherJobs",
  "valueAddedServices",
  "productivity",
  "newBusinessAdded",
  "newClientAddition",
  "clientEngagement",
];

const JOB_TAG_CANONICAL_MAP = new Map(JOB_TAGS.map((t) => [t.toLowerCase(), t]));

const findStakeholderByToken = (token: string, members: StakeholderMember[]) => {
  const clean = token.trim().toLowerCase();
  if (!clean || clean === "all" || clean === "everyone" || clean === "me") return null;

  const exact = members.find((m) => m.name?.trim().toLowerCase() === clean);
  if (exact) return exact;

  const firstMatches = members.filter((m) => {
    const first = m.name?.trim().split(/\s+/)[0]?.toLowerCase();
    return first === clean;
  });
  return firstMatches.length === 1 ? firstMatches[0] : null;
};

/**
 * Resolves @mentions, /jobCategory, and automatic Dojo assignee from chat message text & selections:
 * - Only @name -> assigns to that stakeholder
 * - Both @name and /category -> assigns to that stakeholder under /category
 * - Only /category (no @name) -> self-assigns to message sender (same as @me)
 */
export const resolveChatMessageTaskMeta = ({
  text,
  activeMentions,
  assignedJobMember,
  selectedJobCategory,
  members,
  currentUserId,
  userName,
  currentUserRole,
}: {
  text: string;
  activeMentions: ChatMessageMention[];
  assignedJobMember: { userId?: string | null; name: string; role?: string } | null;
  selectedJobCategory: string | null;
  members: StakeholderMember[];
  currentUserId: string;
  userName: string;
  currentUserRole: string;
}) => {
  const finalMentions: ChatMessageMention[] = [...activeMentions];
  if (
    /@(?:all|everyone)\b/i.test(text) &&
    !finalMentions.some((m) => m.isAll || m.name?.toLowerCase() === "all")
  ) {
    finalMentions.push({ name: "all", isAll: true });
  }

  members.forEach((mem) => {
    if (!mem.name) return;
    const escaped = mem.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const reg = new RegExp(`@${escaped}(?=[\\s.,!?:;]|$)`, "i");
    if (
      reg.test(text) &&
      !finalMentions.some((m) => m.name?.toLowerCase() === mem.name.toLowerCase())
    ) {
      finalMentions.push({ name: mem.name, userId: mem.userId, isAll: false });
    }
  });

  // Also resolve single first-name @mentions (e.g. "@ruchi do a test task")
  const tokenRegex = /(?:^|\s)@([a-zA-Z0-9_.-]+)(?=[\s.,!?:;]|$)/gi;
  let tokenMatch: RegExpExecArray | null;
  while ((tokenMatch = tokenRegex.exec(text)) !== null) {
    const matched = findStakeholderByToken(tokenMatch[1], members);
    if (
      matched &&
      !finalMentions.some(
        (m) =>
          (m.userId && String(m.userId) === String(matched.userId)) ||
          m.name?.toLowerCase() === matched.name.toLowerCase()
      )
    ) {
      finalMentions.push({ name: matched.name, userId: matched.userId, isAll: false });
    }
  }

  let finalJobCategory = selectedJobCategory;
  if (!finalJobCategory) {
    const jobCatMatch = text.match(
      /\/(transaction|portfolioReview|otherJobs|valueAddedServices|productivity|newBusinessAdded|newClientAddition|clientEngagement)\b/i
    );
    if (jobCatMatch) {
      finalJobCategory =
        JOB_TAG_CANONICAL_MAP.get(jobCatMatch[1].toLowerCase()) || jobCatMatch[1];
    }
  }

  const isMeMentioned =
    assignedJobMember?.userId === currentUserId ||
    /@me\b/i.test(text) ||
    finalMentions.some((m) => m.name === "me" || m.name === "@me");

  const concreteMention = finalMentions.find(
    (m) => !m.isAll && m.name?.toLowerCase() !== "all" && m.name !== "me" && m.name !== "@me"
  );
  const hasAllMention = finalMentions.some(
    (m) => m.isAll || m.name?.toLowerCase() === "all"
  );

  let finalAssignedTo = assignedJobMember;
  if (!finalAssignedTo) {
    if (isMeMentioned) {
      finalAssignedTo = {
        userId: currentUserId,
        name: userName,
        role: currentUserRole,
      };
    } else if (concreteMention) {
      const matchedMember =
        members.find(
          (m) =>
            (concreteMention.userId && String(m.userId) === String(concreteMention.userId)) ||
            m.name?.toLowerCase() === concreteMention.name.toLowerCase().trim()
        ) || findStakeholderByToken(concreteMention.name, members);
      if (matchedMember) {
        finalAssignedTo = {
          userId: matchedMember.userId,
          name: matchedMember.name,
          role: matchedMember.role,
        };
      }
    } else if (finalJobCategory && !hasAllMention) {
      finalAssignedTo = {
        userId: currentUserId,
        name: userName,
        role: currentUserRole,
      };
    }
  }

  return {
    finalMentions,
    finalJobCategory,
    finalAssignedTo,
  };
};

const INLINE_MARKERS: Record<"bold" | "italic" | "strikethrough", string> = {
  bold: "*",
  italic: "_",
  strikethrough: "~",
};

const LIST_OR_QUOTE_PREFIX_REGEX = /^\s*(?:\d+[.)]\s+|(?:[-•]|\*(?=\s))\s+|>\s?)/;
const NUMBERED_LINE_REGEX = /^\s*(\d+)([.)])\s+(.*)$/;
const BULLET_LINE_REGEX = /^\s*(?:[-•]|\*(?=\s))\s+(.*)$/;
const QUOTE_LINE_REGEX = /^\s*>\s?(.*)$/;

const getLineBounds = (value: string, start: number, end: number) => {
  const safeStart = Math.max(0, Math.min(start, value.length));
  const safeEnd = Math.max(safeStart, Math.min(end, value.length));
  const lineStart = safeStart === 0 ? 0 : value.lastIndexOf("\n", safeStart - 1) + 1;
  const adjustedEnd =
    safeEnd > lineStart && value[safeEnd - 1] === "\n" ? safeEnd - 1 : safeEnd;
  const nextNewline = value.indexOf("\n", adjustedEnd);
  const lineEnd = nextNewline === -1 ? value.length : nextNewline;
  return { lineStart, lineEnd };
};

/**
 * Returns true if the message uses multi-line paragraphs, lists, quotes, or fenced code blocks.
 */
export const isStructuredMessageContent = (text?: string | null): boolean => {
  if (!text) return false;
  if (text.includes("\n")) return true;
  return (
    NUMBERED_LINE_REGEX.test(text) ||
    BULLET_LINE_REGEX.test(text) ||
    QUOTE_LINE_REGEX.test(text) ||
    /^```[\s\S]*```$/.test(text.trim())
  );
};

/**
 * Continues numbered lists, bullet lists, or quotes on Shift+Enter, or exits an empty list prefix.
 */
export const continueListOnNewline = (
  value: string,
  start: number,
  end: number
): {
  handled: boolean;
  nextValue: string;
  nextCursor: number;
} => {
  const safeStart = Math.max(0, Math.min(start, value.length));
  const safeEnd = Math.max(safeStart, Math.min(end, value.length));
  const lineStart = safeStart === 0 ? 0 : value.lastIndexOf("\n", safeStart - 1) + 1;
  const lineBeforeCursor = value.slice(lineStart, safeStart);

  const numMatch = lineBeforeCursor.match(/^(\s*)(\d+)([.)])\s+(.*)$/);
  if (numMatch) {
    const [, indent, numStr, sep, itemText] = numMatch;
    if (!itemText.trim()) {
      const nextValue = value.slice(0, lineStart) + value.slice(safeEnd);
      return { handled: true, nextValue, nextCursor: lineStart };
    }
    const insertion = `\n${indent}${Number(numStr) + 1}${sep} `;
    const nextValue = value.slice(0, safeStart) + insertion + value.slice(safeEnd);
    return { handled: true, nextValue, nextCursor: safeStart + insertion.length };
  }

  const bulletMatch = lineBeforeCursor.match(/^(\s*)([-•*])\s+(.*)$/);
  if (bulletMatch) {
    const [, indent, bullet, itemText] = bulletMatch;
    if (!itemText.trim()) {
      const nextValue = value.slice(0, lineStart) + value.slice(safeEnd);
      return { handled: true, nextValue, nextCursor: lineStart };
    }
    const insertion = `\n${indent}${bullet} `;
    const nextValue = value.slice(0, safeStart) + insertion + value.slice(safeEnd);
    return { handled: true, nextValue, nextCursor: safeStart + insertion.length };
  }

  const quoteMatch = lineBeforeCursor.match(/^(\s*)>\s?(.*)$/);
  if (quoteMatch) {
    const [, indent, quoteText] = quoteMatch;
    if (!quoteText.trim()) {
      const nextValue = value.slice(0, lineStart) + value.slice(safeEnd);
      return { handled: true, nextValue, nextCursor: lineStart };
    }
    const insertion = `\n${indent}> `;
    const nextValue = value.slice(0, safeStart) + insertion + value.slice(safeEnd);
    return { handled: true, nextValue, nextCursor: safeStart + insertion.length };
  }

  return { handled: false, nextValue: value, nextCursor: safeStart };
};

/**
 * Inspects which formatting markers currently wrap or prefix the active selection/cursor line.
 */
export const getActiveChatFormats = (
  value: string,
  start: number,
  end: number
): Set<ChatFormatType> => {
  const active = new Set<ChatFormatType>();
  if (!value) return active;

  const { lineStart, lineEnd } = getLineBounds(value, start, end);
  const lines = value.slice(lineStart, lineEnd).split("\n").filter((l) => l.trim().length > 0);
  if (lines.length > 0) {
    if (lines.every((l) => NUMBERED_LINE_REGEX.test(l))) active.add("numbered");
    if (lines.every((l) => BULLET_LINE_REGEX.test(l))) active.add("bulleted");
    if (lines.every((l) => QUOTE_LINE_REGEX.test(l))) active.add("quote");
  }

  if (start >= end) return active;

  const selected = value.slice(start, end);
  const trimmed = selected.trim();
  if (!trimmed) return active;

  const checkInline = (fmt: "bold" | "italic" | "strikethrough") => {
    const marker = INLINE_MARKERS[fmt];
    const wrappedInside =
      trimmed.length > marker.length * 2 &&
      trimmed.startsWith(marker) &&
      trimmed.endsWith(marker);
    const wrappedOutside =
      start >= marker.length &&
      value.slice(start - marker.length, start) === marker &&
      value.slice(end, end + marker.length) === marker;
    if (wrappedInside || wrappedOutside) active.add(fmt);
  };

  checkInline("bold");
  checkInline("italic");
  checkInline("strikethrough");

  const monoTripleInside = trimmed.length > 6 && trimmed.startsWith("```") && trimmed.endsWith("```");
  const monoSingleInside = trimmed.length > 2 && trimmed.startsWith("`") && trimmed.endsWith("`");
  const monoTripleOutside =
    start >= 3 && value.slice(start - 3, start) === "```" && value.slice(end, end + 3) === "```";
  const monoSingleOutside =
    start >= 1 && value.slice(start - 1, start) === "`" && value.slice(end, end + 1) === "`";
  if (monoTripleInside || monoSingleInside || monoTripleOutside || monoSingleOutside) {
    active.add("monospace");
  }

  return active;
};

/**
 * Applies or toggles WhatsApp-style formatting on selected text, or starts/toggles a list/quote on the current line.
 */
export const applyChatTextFormat = (
  value: string,
  start: number,
  end: number,
  format: ChatFormatType
): { nextValue: string; nextSelectionStart: number; nextSelectionEnd: number } => {
  const safeStart = Math.max(0, Math.min(start, value.length));
  const safeEnd = Math.max(safeStart, Math.min(end, value.length));

  if (format === "numbered" || format === "bulleted" || format === "quote") {
    const { lineStart, lineEnd } = getLineBounds(value, safeStart, safeEnd);
    const block = value.slice(lineStart, lineEnd);

    // When cursor is on an empty line with no selection, insert list/quote starter cleanly
    if (safeStart === safeEnd && !block.trim()) {
      const starter = format === "numbered" ? "1. " : format === "bulleted" ? "- " : "> ";
      const nextValue = value.slice(0, lineStart) + starter + value.slice(lineEnd);
      const cursorPos = lineStart + starter.length;
      return {
        nextValue,
        nextSelectionStart: cursorPos,
        nextSelectionEnd: cursorPos,
      };
    }

    const lines = block.split("\n");
    const nonEmptyLines = lines.filter((l) => l.trim().length > 0);

    let formattedLines: string[];
    if (format === "numbered") {
      const allNumbered =
        nonEmptyLines.length > 0 && nonEmptyLines.every((l) => NUMBERED_LINE_REGEX.test(l));
      let counter = 1;
      formattedLines = lines.map((line) => {
        if (!line.trim()) return line;
        const stripped = line.replace(LIST_OR_QUOTE_PREFIX_REGEX, "");
        return allNumbered ? stripped : `${counter++}. ${stripped}`;
      });
    } else if (format === "bulleted") {
      const allBulleted =
        nonEmptyLines.length > 0 && nonEmptyLines.every((l) => BULLET_LINE_REGEX.test(l));
      formattedLines = lines.map((line) => {
        if (!line.trim()) return line;
        const stripped = line.replace(LIST_OR_QUOTE_PREFIX_REGEX, "");
        return allBulleted ? stripped : `- ${stripped}`;
      });
    } else {
      const allQuoted =
        nonEmptyLines.length > 0 && nonEmptyLines.every((l) => QUOTE_LINE_REGEX.test(l));
      formattedLines = lines.map((line) => {
        if (!line.trim()) return line;
        const stripped = line.replace(LIST_OR_QUOTE_PREFIX_REGEX, "");
        return allQuoted ? stripped : `> ${stripped}`;
      });
    }

    const replacement = formattedLines.join("\n");
    const nextValue = value.slice(0, lineStart) + replacement + value.slice(lineEnd);
    return safeStart === safeEnd
      ? {
          nextValue,
          nextSelectionStart: lineStart + replacement.length,
          nextSelectionEnd: lineStart + replacement.length,
        }
      : {
          nextValue,
          nextSelectionStart: lineStart,
          nextSelectionEnd: lineStart + replacement.length,
        };
  }

  if (safeStart === safeEnd) {
    const marker = format === "monospace" ? "`" : INLINE_MARKERS[format];
    const nextValue = value.slice(0, safeStart) + `${marker}${marker}` + value.slice(safeEnd);
    const insideCursor = safeStart + marker.length;
    return {
      nextValue,
      nextSelectionStart: insideCursor,
      nextSelectionEnd: insideCursor,
    };
  }

  const selected = value.slice(safeStart, safeEnd);
  const wsMatch = selected.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const leadingWs = wsMatch ? wsMatch[1] : "";
  const core = wsMatch ? wsMatch[2] : selected;
  const trailingWs = wsMatch ? wsMatch[3] : "";

  if (!core) {
    return { nextValue: value, nextSelectionStart: safeStart, nextSelectionEnd: safeEnd };
  }

  const coreStart = safeStart + leadingWs.length;
  const coreEnd = safeEnd - trailingWs.length;

  let marker: string;
  if (format === "monospace") {
    if (core.startsWith("```") && core.endsWith("```") && core.length > 6) {
      marker = "```";
    } else if (
      coreStart >= 3 &&
      value.slice(coreStart - 3, coreStart) === "```" &&
      value.slice(coreEnd, coreEnd + 3) === "```"
    ) {
      marker = "```";
    } else if (core.startsWith("`") && core.endsWith("`") && core.length > 2) {
      marker = "`";
    } else if (
      coreStart >= 1 &&
      value.slice(coreStart - 1, coreStart) === "`" &&
      value.slice(coreEnd, coreEnd + 1) === "`"
    ) {
      marker = "`";
    } else {
      marker = core.includes("\n") ? "```" : "`";
    }
  } else {
    marker = INLINE_MARKERS[format];
  }

  const mLen = marker.length;

  if (core.length > mLen * 2 && core.startsWith(marker) && core.endsWith(marker)) {
    const unwrapped = core.slice(mLen, -mLen);
    const nextValue = value.slice(0, coreStart) + unwrapped + value.slice(coreEnd);
    return {
      nextValue,
      nextSelectionStart: coreStart,
      nextSelectionEnd: coreStart + unwrapped.length,
    };
  }

  if (
    coreStart >= mLen &&
    value.slice(coreStart - mLen, coreStart) === marker &&
    value.slice(coreEnd, coreEnd + mLen) === marker
  ) {
    const nextValue =
      value.slice(0, coreStart - mLen) + core + value.slice(coreEnd + mLen);
    return {
      nextValue,
      nextSelectionStart: coreStart - mLen,
      nextSelectionEnd: coreStart - mLen + core.length,
    };
  }

  const wrapped = `${marker}${core}${marker}`;
  const nextValue = value.slice(0, coreStart) + wrapped + value.slice(coreEnd);
  return {
    nextValue,
    nextSelectionStart: coreStart,
    nextSelectionEnd: coreStart + wrapped.length,
  };
};

interface RenderOptions {
  mentions?: ChatMessageMention[];
  members?: StakeholderMember[];
  isMe?: boolean;
  variant?: "page" | "widget";
}

const buildMentionAndTagRegex = (
  mentions?: ChatMessageMention[],
  members?: StakeholderMember[]
) => {
  const candidateNames = new Set<string>(["all", "everyone", "me"]);
  mentions?.forEach((m) => {
    if (m.name) {
      const trimmedName = m.name.trim();
      candidateNames.add(trimmedName);
      const first = trimmedName.split(/\s+/)[0];
      if (first) candidateNames.add(first);
    }
  });
  members?.forEach((m) => {
    if (m.name) {
      const trimmedName = m.name.trim();
      candidateNames.add(trimmedName);
      const first = trimmedName.split(/\s+/)[0];
      if (first) candidateNames.add(first);
    }
  });

  const sortedNames = Array.from(candidateNames)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

  const mentionPart =
    sortedNames.length > 0 ? `@(?:${sortedNames.join("|")})` : `@[a-zA-Z0-9_]+`;
  const jobPart = `/(?:${JOB_TAGS.join("|")})`;
  return new RegExp(`(${mentionPart}|${jobPart})(?=[\\s.,!?:;]|$)`, "gi");
};

const renderMentionsAndJobTags = (
  text: string,
  highlightRegex: RegExp,
  isMe: boolean,
  variant: "page" | "widget"
): React.ReactNode => {
  const parts = text.split(highlightRegex);
  const mentionColor =
    variant === "widget"
      ? isMe
        ? "text-[#86efac]"
        : "text-[#00a884]"
      : isMe
        ? "text-emerald-700"
        : "text-[#00a884]";
  const jobColor =
    variant === "widget"
      ? isMe
        ? "text-cyan-200"
        : "text-sky-600"
      : isMe
        ? "text-purple-700"
        : "text-sky-600";

  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith("@")) {
      return (
        <span key={idx} className={`font-bold transition-colors ${mentionColor}`}>
          {part}
        </span>
      );
    }
    if (part.startsWith("/")) {
      return (
        <span key={idx} className={`font-mono font-bold transition-colors ${jobColor}`}>
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
};

const INLINE_TOKEN_REGEX =
  /```([^\n][\s\S]*?)```|`([^`\n]+)`|(?<![*\w])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?![*\w])|(?<![_\w])_([^\s_](?:[^_\n]*?[^\s_])?)_(?![_\w])|(?<![~\w])~([^\s~](?:[^~\n]*?[^\s~])?)~(?![~\w])/g;

const renderInlineFormattedText = (
  text: string,
  highlightRegex: RegExp,
  isMe: boolean,
  variant: "page" | "widget",
  depth = 0
): React.ReactNode => {
  if (!text) return null;
  if (depth > 3) {
    return renderMentionsAndJobTags(text, highlightRegex, isMe, variant);
  }

  const codePillClass =
    variant === "widget" && isMe
      ? "font-mono text-[0.9em] bg-white/20 text-white px-1 py-0.5 rounded"
      : "font-mono text-[0.9em] bg-black/5 text-slate-900 px-1 py-0.5 rounded border border-black/10";

  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;
  const regex = new RegExp(INLINE_TOKEN_REGEX.source, "g");
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(
        <React.Fragment key={`t-${lastIdx}`}>
          {renderMentionsAndJobTags(
            text.slice(lastIdx, match.index),
            highlightRegex,
            isMe,
            variant
          )}
        </React.Fragment>
      );
    }

    if (match[1] !== undefined || match[2] !== undefined) {
      const codeText = match[1] ?? match[2];
      nodes.push(
        <code key={`c-${match.index}`} className={codePillClass}>
          {codeText}
        </code>
      );
    } else if (match[3] !== undefined) {
      nodes.push(
        <strong key={`b-${match.index}`} className="font-bold">
          {renderInlineFormattedText(match[3], highlightRegex, isMe, variant, depth + 1)}
        </strong>
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <em key={`i-${match.index}`} className="italic">
          {renderInlineFormattedText(match[4], highlightRegex, isMe, variant, depth + 1)}
        </em>
      );
    } else if (match[5] !== undefined) {
      nodes.push(
        <del key={`s-${match.index}`} className="line-through opacity-80">
          {renderInlineFormattedText(match[5], highlightRegex, isMe, variant, depth + 1)}
        </del>
      );
    }

    lastIdx = regex.lastIndex;
  }

  if (lastIdx < text.length) {
    nodes.push(
      <React.Fragment key={`t-${lastIdx}`}>
        {renderMentionsAndJobTags(text.slice(lastIdx), highlightRegex, isMe, variant)}
      </React.Fragment>
    );
  }

  return nodes;
};

/**
 * Renders structured WhatsApp-style messages with aligned numbered lists, bullet points, quotes, code blocks, paragraphs, @mentions, and /jobCategory tags.
 */
export const renderFormattedChatText = (
  content: string,
  options: RenderOptions = {}
): React.ReactNode => {
  if (!content) return null;
  const { mentions, members, isMe = false, variant = "page" } = options;
  const highlightRegex = buildMentionAndTagRegex(mentions, members);

  const lines = content.split("\n");

  // Fast path: plain single-line text keeps inline timestamp behavior crisp
  if (
    lines.length === 1 &&
    !NUMBERED_LINE_REGEX.test(lines[0]) &&
    !BULLET_LINE_REGEX.test(lines[0]) &&
    !QUOTE_LINE_REGEX.test(lines[0])
  ) {
    return renderInlineFormattedText(lines[0], highlightRegex, isMe, variant);
  }

  const blocks: React.ReactNode[] = [];
  let i = 0;

  const quoteClass =
    variant === "widget" && isMe
      ? "border-l-3 border-white/80 bg-white/15 pl-2.5 pr-2 py-1 rounded-r-lg space-y-0.5"
      : isMe
        ? "border-l-3 border-purple-500 bg-white/65 pl-2.5 pr-2 py-1 rounded-r-lg space-y-0.5"
        : "border-l-3 border-indigo-500 bg-white/75 pl-2.5 pr-2 py-1 rounded-r-lg space-y-0.5";

  const codeBlockClass =
    variant === "widget" && isMe
      ? "block font-mono text-[0.9em] bg-black/20 text-white px-2.5 py-1.5 rounded-lg whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
      : "block font-mono text-[0.9em] bg-slate-900/5 text-slate-900 border border-slate-300/60 px-2.5 py-1.5 rounded-lg whitespace-pre-wrap break-words [overflow-wrap:anywhere]";

  const markerTone =
    variant === "widget" && isMe
      ? "text-white/90"
      : isMe
        ? "text-purple-800/85"
        : "text-indigo-700/85";

  while (i < lines.length) {
    const line = lines[i];

    // Blank spacer line
    if (!line.trim()) {
      while (i < lines.length && !lines[i].trim()) {
        i += 1;
      }
      if (blocks.length > 0 && i < lines.length) {
        blocks.push(<div key={`sp-${i}`} className="h-1" aria-hidden="true" />);
      }
      continue;
    }

    // Multi-line ```code``` block
    if (line.trimStart().startsWith("```") && !line.trim().slice(3).includes("```")) {
      const codeLines: string[] = [];
      const firstAfter = line.replace(/^\s*```/, "");
      if (firstAfter) codeLines.push(firstAfter);
      i += 1;
      let closed = false;
      while (i < lines.length) {
        if (lines[i].trimEnd().endsWith("```")) {
          const beforeClose = lines[i].replace(/```\s*$/, "");
          if (beforeClose) codeLines.push(beforeClose);
          closed = true;
          i += 1;
          break;
        }
        codeLines.push(lines[i]);
        i += 1;
      }
      if (closed) {
        blocks.push(
          <code key={`cb-${i}`} className={codeBlockClass}>
            {codeLines.join("\n")}
          </code>
        );
        continue;
      }
      blocks.push(
        <p key={`p-cb-${i}`} className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
          {renderInlineFormattedText(
            [line, ...codeLines].join("\n"),
            highlightRegex,
            isMe,
            variant
          )}
        </p>
      );
      break;
    }

    // Quote block (> ...)
    if (QUOTE_LINE_REGEX.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && QUOTE_LINE_REGEX.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i += 1;
      }
      blocks.push(
        <blockquote key={`q-${i}`} className={quoteClass}>
          {quoteLines.map((ql, qi) => (
            <p key={qi} className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              {ql
                ? renderInlineFormattedText(ql, highlightRegex, isMe, variant)
                : "\u00A0"}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Bulleted list (- ..., • ..., or * ...) with aligned hanging indent
    if (BULLET_LINE_REGEX.test(line)) {
      const items: string[] = [];
      while (i < lines.length && BULLET_LINE_REGEX.test(lines[i])) {
        const match = lines[i].match(BULLET_LINE_REGEX);
        items.push(match ? match[1] : lines[i]);
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="space-y-1 pl-0.5 list-none">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className={`w-3.5 text-center font-bold shrink-0 select-none ${markerTone}`}
              >
                •
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {renderInlineFormattedText(item, highlightRegex, isMe, variant)}
              </span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered list (1. ..., 1) ...) with aligned tabular numbers and hanging indent
    if (NUMBERED_LINE_REGEX.test(line)) {
      const items: Array<{ num: string; sep: string; text: string }> = [];
      while (i < lines.length && NUMBERED_LINE_REGEX.test(lines[i])) {
        const match = lines[i].match(NUMBERED_LINE_REGEX);
        if (match) {
          items.push({ num: match[1], sep: match[2], text: match[3] });
        }
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="space-y-1 pl-0.5 list-none">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span
                className={`min-w-[1.25rem] text-right font-semibold tabular-nums shrink-0 select-none ${markerTone}`}
              >
                {item.num}
                {item.sep}
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {renderInlineFormattedText(item.text, highlightRegex, isMe, variant)}
              </span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Group consecutive plain lines into one clean aligned paragraph block
    const paragraphLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !(lines[i].trimStart().startsWith("```") && !lines[i].trim().slice(3).includes("```")) &&
      !QUOTE_LINE_REGEX.test(lines[i]) &&
      !BULLET_LINE_REGEX.test(lines[i]) &&
      !NUMBERED_LINE_REGEX.test(lines[i])
    ) {
      paragraphLines.push(lines[i]);
      i += 1;
    }

    blocks.push(
      <p
        key={`p-${i}`}
        className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
      >
        {paragraphLines.map((pl, pi) => (
          <React.Fragment key={pi}>
            {renderInlineFormattedText(pl, highlightRegex, isMe, variant)}
            {pi < paragraphLines.length - 1 ? "\n" : null}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className="space-y-1 text-left leading-[1.45]">{blocks}</div>;
};

/** Formats an ISO timestamp for chat message bubbles (e.g. `10:45 AM`). */
export function formatChatTime(isoString?: string): string {
  if (!isoString) return "";
  return new Date(isoString).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

/** Resolves the deleted-message tombstone banner copy for sender vs recipients. */
export function getDeletedNoticeLabel(msg: ChatMessageItem, currentUserId?: string): string {
  if (msg.deletedBy && currentUserId && String(msg.deletedBy) === String(currentUserId)) {
    return "You deleted this message";
  }
  return `${msg.deletedByName || msg.senderName || "Someone"} has deleted the message`;
}

/** Builds a clean client tombstone state when a message is deleted. */
export function buildDeletedTombstoneMessage(
  msg: ChatMessageItem,
  currentUserId?: string,
  actorName?: string
): ChatMessageItem {
  return {
    ...msg,
    isDeleted: true,
    deletedBy: currentUserId || msg.senderId,
    deletedByName: actorName || msg.senderName,
    deletedAt: new Date().toISOString(),
    message: "",
    attachments: [],
    mentions: [],
    assignedTo: null,
    isPinned: false,
    reactions: [],
  };
}

export type MessageReceiptStatus = "optimistic" | "read" | "delivered" | "sent";

/** Computes WhatsApp-style receipt state: read (all read), delivered (all online), or sent. */
export function getMessageReceiptStatus(
  msg: ChatMessageItem,
  members: StakeholderMember[],
  currentUserId?: string
): MessageReceiptStatus {
  if (msg.isOptimistic) return "optimistic";

  const otherMembers = members.filter((mem) => String(mem.userId) !== String(currentUserId));
  const readUserIds = new Set(
    (msg.readBy || []).map((r: string | { userId?: string | { _id?: string } }) => {
      if (typeof r === "string") return r;
      return String(typeof r?.userId === "object" && r?.userId?._id ? r.userId._id : r?.userId || r);
    })
  );

  const hasOtherMembers = otherMembers.length > 0;
  const allRead = hasOtherMembers
    ? otherMembers.every((mem) => readUserIds.has(String(mem.userId)))
    : (msg.readBy || []).length > 1;

  if (allRead) return "read";
  if (hasOtherMembers && otherMembers.every((mem) => Boolean(mem.isOnline))) return "delivered";
  return "sent";
}

/** Applies an optimistic emoji reaction toggle/swap for the current user. */
export function computeUpdatedReactions(
  currentReactions: ChatMessageReaction[] | undefined,
  userId: string | undefined,
  userName: string,
  emoji: string
): ChatMessageReaction[] {
  const list = currentReactions || [];
  const existingIdx = list.findIndex((r) => String(r.userId) === String(userId));

  if (existingIdx >= 0) {
    if (list[existingIdx].emoji === emoji) {
      return list.filter((_, idx) => idx !== existingIdx);
    }
    return list.map((r, idx) =>
      idx === existingIdx ? { ...r, emoji, createdAt: new Date().toISOString() } : r
    );
  }

  return [
    ...list,
    {
      emoji,
      userId: String(userId || "me"),
      userName: userName || "You",
      createdAt: new Date().toISOString(),
    },
  ];
}

const isSameMessageSnapshot = (a: ChatMessageItem, b: ChatMessageItem): boolean => {
  if (a === b) return true;
  return (
    a._id === b._id &&
    (a.updatedAt || "") === (b.updatedAt || "") &&
    Boolean(a.isDeleted) === Boolean(b.isDeleted) &&
    Boolean(a.isEdited) === Boolean(b.isEdited) &&
    Boolean(a.isPinned) === Boolean(b.isPinned) &&
    a.message === b.message &&
    (a.tag || "") === (b.tag || "") &&
    (a.jobCategory || "") === (b.jobCategory || "") &&
    (a.assignedTo?.name || "") === (b.assignedTo?.name || "") &&
    (a.reactions?.length || 0) === (b.reactions?.length || 0) &&
    (a.readBy?.length || 0) === (b.readBy?.length || 0)
  );
};

/**
 * Merges full-page, paginated, or incremental delta chat messages while keeping
 * stable object references for unchanged items so React.memo bubbles skip re-renders.
 */
export function mergeChatMessages(
  prev: ChatMessageItem[],
  incoming: ChatMessageItem[],
  options: { replace?: boolean } = {}
): ChatMessageItem[] {
  const prevById = new Map<string, ChatMessageItem>();
  for (const item of prev) {
    prevById.set(item._id, item);
  }

  if (options.replace) {
    const inFlightOptimistic = prev.filter((m) => m.isOptimistic);
    const nextList = incoming.map((inc) => {
      const existing = prevById.get(inc._id);
      return existing && isSameMessageSnapshot(existing, inc) ? existing : inc;
    });
    const nextIds = new Set(nextList.map((m) => m._id));
    for (const opt of inFlightOptimistic) {
      if (!nextIds.has(opt._id)) nextList.push(opt);
    }
    return nextList;
  }

  if (incoming.length === 0) return prev;

  let changed = false;
  const merged = new Map<string, ChatMessageItem>(prevById);

  for (const inc of incoming) {
    const existing = merged.get(inc._id);
    if (!existing) {
      merged.set(inc._id, inc);
      changed = true;
    } else if (!isSameMessageSnapshot(existing, inc)) {
      merged.set(inc._id, inc);
      changed = true;
    }
  }

  if (!changed) return prev;

  return Array.from(merged.values()).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

/** Formats Today / Yesterday / Full Date divider labels for chat threads. */
export function formatChatDateDivider(isoString: string): string {
  const d = new Date(isoString);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMsgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfMsgDay) / (24 * 60 * 60 * 1000));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
