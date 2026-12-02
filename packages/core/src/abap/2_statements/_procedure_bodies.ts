import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {Pragma} from "../1_lexer/tokens";

export type SplitStatement = {pre: AbstractToken[], post: AbstractToken[], colon: AbstractToken | undefined};
export type HeldStatement = SplitStatement | {comment: AbstractToken, index: number};

// with skipProcedureBodies, the statements after a plain "METHOD name.", a FORM or a "FUNCTION name." are held
// back while the body is read and dropped at its end statement, before they are matched, together with their
// tokens; for objects whose procedure implementations nothing outside the object reads. The source is assumed to
// be without syntax errors. A body is kept when dropping it could change what the rest of the object means: a
// macro defined in it is visible after the procedure, a program INCLUDE brings statements from elsewhere. A
// method with additions (BY DATABASE, BY KERNEL MODULE) is left to the normal parse
export class ProcedureBodies {
  /** statements of the body being read, undefined outside a body */
  private held: HeldStatement[] | undefined = undefined;
  /** first word of the statement ending the body being read */
  private endWord = "";
  /** token index range of the held statements, [start, end) */
  private start = 0;
  private end = 0;
  /** token index ranges of the dropped bodies, [from, to), ascending */
  private readonly dropped: [number, number][] = [];
  /** between DEFINE and END-OF-DEFINITION outside a body, the statements there are the macro's text */
  private inMacro = false;

  /** holds a comment of the body being read */
  public holdComment(token: AbstractToken, index: number): boolean {
    if (this.held === undefined) {
      return false;
    }
    this.held.push({comment: token, index});
    return true;
  }

  /** the statements to add to the file now, none while a body is held; next is the index of the token after it */
  public statement(statement: SplitStatement, next: number): HeldStatement[] {
    const words = ProcedureBodies.words(statement);
    let add: HeldStatement[] = [];
    if (this.held !== undefined) {
      if (words[0] === this.endWord) {
        this.drop();
      } else if (ProcedureBodies.keepsBody(words)) {
        add = this.release();
      } else {
        this.held.push(statement);
        this.end = next;
        return [];
      }
    }
    add.push(statement);
    this.startBody(statement, words, next);
    return add;
  }

  /** after a statement outside a body: holds the statements that follow if it starts a body to skip */
  private startBody(statement: SplitStatement, words: readonly string[], next: number) {
    if (words[0] === "DEFINE") {
      this.inMacro = true;
    } else if (words.join("") === "END-OF-DEFINITION") {
      this.inMacro = false;
    } else if (statement.colon === undefined && this.inMacro === false) {
      const endWord = ProcedureBodies.endWord(words);
      if (endWord !== undefined) {
        this.held = [];
        this.endWord = endWord;
        this.start = next;
        this.end = next;
      }
    }
  }

  /** the held statements, their body is parsed after all */
  public release(): HeldStatement[] {
    const held = this.held ?? [];
    this.held = undefined;
    return held;
  }

  /** the file tokens without the dropped bodies */
  public keptTokens(tokens: readonly AbstractToken[]): readonly AbstractToken[] {
    if (this.dropped.length === 0) {
      return tokens;
    }
    const kept: AbstractToken[] = [];
    let from = 0;
    for (const [start, end] of this.dropped) {
      for (let i = from; i < start; i++) {
        kept.push(tokens[i]);
      }
      from = end;
    }
    for (let i = from; i < tokens.length; i++) {
      kept.push(tokens[i]);
    }
    return kept;
  }

  private drop() {
    this.dropped.push([this.start, this.end]);
    for (const held of this.held ?? []) {
      // a comment after the last statement of the body
      if ("comment" in held && held.index >= this.end) {
        this.dropped.push([held.index, held.index + 1]);
      }
    }
    this.held = undefined;
  }

  /** the end statement's first word if the statement starts a body to skip: "METHOD name." and "FUNCTION name."
   * with nothing else but pragmas, a FORM with or without parameters */
  private static endWord(words: readonly string[]): string | undefined {
    if (words[0] === "METHOD" && words[2] === ".") {
      return "ENDMETHOD";
    } else if (words[0] === "FUNCTION" && words[2] === ".") {
      return "ENDFUNCTION";
    } else if (words[0] === "FORM" && /\w/.test(words[1] ?? "")) {
      // a name follows FORM, not "=", "->", "=>" or "-" of a statement on a variable named form
      return "ENDFORM";
    }
    return undefined;
  }

  /** a statement in a held body after which the body is parsed after all: a macro definition, a program INCLUDE */
  private static keepsBody(words: readonly string[]): boolean {
    return words[0] === "DEFINE"
      || (words[0] === "INCLUDE" && words[1] !== "TYPE" && words[1] !== "STRUCTURE");
  }

  /** the first five upper case token strings of a statement, without pragmas; END-OF-DEFINITION is five tokens */
  private static words(statement: SplitStatement): string[] {
    const ret: string[] = [];
    for (const tokens of [statement.pre, statement.post]) {
      for (const t of tokens) {
        if (ret.length === 5) {
          return ret;
        } else if (!(t instanceof Pragma)) {
          ret.push(t.getStr().toUpperCase());
        }
      }
    }
    return ret;
  }
}
