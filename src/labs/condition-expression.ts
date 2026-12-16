/**
 * Shared parser/evaluator for lab mastery conditions.
 *
 * Grammar (standard boolean precedence: `&&` binds tighter than `||`):
 *   expr    := or
 *   or      := and ( "||" and )*
 *   and     := primary ( "&&" primary )*
 *   primary := "(" expr ")" | atom
 *
 * An atom is a lab-defined verb with an optional `:argument` suffix. Argument
 * text is otherwise opaque to the parser: commas, spaces, equals signs,
 * negative numbers, and single `|` characters stay intact.
 */

export type ConditionNode =
  | { type: "atom"; atom: string }
  | { type: "and"; left: ConditionNode; right: ConditionNode }
  | { type: "or"; left: ConditionNode; right: ConditionNode };

export interface ParsedCondition {
  ast: ConditionNode | null;
  atoms: string[];
  errors: string[];
}

type Token =
  | { type: "and" }
  | { type: "or" }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "atom"; value: string };

function tokenize(condition: string, atoms: string[], errors: string[]): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < condition.length) {
    const ch = condition[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === "&" && condition[i + 1] === "&") {
      tokens.push({ type: "and" });
      i += 2;
      continue;
    }
    if (ch === "|" && condition[i + 1] === "|") {
      tokens.push({ type: "or" });
      i += 2;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i += 1;
      continue;
    }

    let start = i;
    while (i < condition.length) {
      if (
        (condition[i] === "&" && condition[i + 1] === "&") ||
        (condition[i] === "|" && condition[i + 1] === "|") ||
        condition[i] === "(" ||
        condition[i] === ")"
      ) {
        break;
      }
      i += 1;
    }
    const atom = condition.slice(start, i).trim();
    if (!atom) {
      errors.push("empty condition atom");
      // Avoid an infinite loop if an unexpected delimiter appears.
      if (i === start) i += 1;
      continue;
    }
    // Bare verbs cannot contain whitespace; arguments such as
    // `stdout_contains:15 10` are allowed to keep internal spaces.
    if (!atom.includes(":") && /\s/.test(atom)) {
      errors.push(`unexpected whitespace in condition atom "${atom}"`);
    }
    atoms.push(atom);
    tokens.push({ type: "atom", value: atom });
  }
  return tokens;
}

export function parseConditionExpression(condition: string): ParsedCondition {
  const atoms: string[] = [];
  const errors: string[] = [];
  const source = typeof condition === "string" ? condition : "";
  const tokens = tokenize(source, atoms, errors);
  if (tokens.length === 0) {
    if (errors.length === 0) errors.push("empty condition");
    return { ast: null, atoms, errors };
  }

  let pos = 0;
  const peek = (): Token | undefined => tokens[pos];

  function parsePrimary(): ConditionNode | null {
    const tok = peek();
    if (!tok) {
      errors.push("expected condition atom or '('");
      return null;
    }
    if (tok.type === "lparen") {
      pos += 1;
      const inner = parseOr();
      if (!inner) return null;
      const close = peek();
      if (!close || close.type !== "rparen") {
        errors.push("unbalanced parentheses: missing ')'");
        return null;
      }
      pos += 1;
      return inner;
    }
    if (tok.type === "atom") {
      pos += 1;
      return { type: "atom", atom: tok.value };
    }
    errors.push(
      tok.type === "rparen"
        ? "unexpected ')'"
        : "expected condition atom or '(' before boolean operator",
    );
    return null;
  }

  function parseAnd(): ConditionNode | null {
    let left = parsePrimary();
    if (!left) return null;
    while (peek()?.type === "and") {
      pos += 1;
      const right = parsePrimary();
      if (!right) return null;
      left = { type: "and", left, right };
    }
    return left;
  }

  function parseOr(): ConditionNode | null {
    let left = parseAnd();
    if (!left) return null;
    while (peek()?.type === "or") {
      pos += 1;
      const right = parseAnd();
      if (!right) return null;
      left = { type: "or", left, right };
    }
    return left;
  }

  const ast = parseOr();
  if (ast && pos < tokens.length) {
    const extra = tokens[pos];
    if (extra.type === "rparen") errors.push("unbalanced parentheses: unexpected ')'");
    else errors.push("unexpected token after condition expression");
  }

  if (errors.length > 0 || !ast) {
    return { ast: null, atoms, errors: errors.length > 0 ? errors : ["invalid condition"] };
  }
  return { ast, atoms, errors: [] };
}

/** Evaluates an already-parsed AST with short-circuit semantics. */
export function evaluateConditionAst(
  node: ConditionNode,
  evaluateAtom: (atom: string) => boolean,
): boolean {
  if (node.type === "atom") return evaluateAtom(node.atom);
  if (node.type === "and") {
    return (
      evaluateConditionAst(node.left, evaluateAtom) &&
      evaluateConditionAst(node.right, evaluateAtom)
    );
  }
  return (
    evaluateConditionAst(node.left, evaluateAtom) ||
    evaluateConditionAst(node.right, evaluateAtom)
  );
}

/**
 * Parses and evaluates a condition string. Invalid expressions evaluate to
 * false rather than throwing; `validateConditionForLab` is the static gate.
 */
export function evaluateConditionExpression(
  condition: string,
  evaluateAtom: (atom: string) => boolean,
): boolean {
  const parsed = parseConditionExpression(condition);
  if (!parsed.ast || parsed.errors.length > 0) return false;
  return evaluateConditionAst(parsed.ast, evaluateAtom);
}

/** Splits a compound condition into leaf atoms (for validation and reporting). */
export function splitConditionAtoms(condition: string): string[] {
  const atoms: string[] = [];
  const errors: string[] = [];
  tokenize(typeof condition === "string" ? condition : "", atoms, errors);
  return atoms;
}
