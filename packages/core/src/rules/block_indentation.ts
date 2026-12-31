import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {Pragma} from "../abap/1_lexer/tokens";
import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {Comment, MacroCall, MacroContent, NativeSQL, Unknown} from "../abap/2_statements/statements/_statement";
import {StatementNode} from "../abap/nodes";
import {EditHelper, IEdit} from "../edit_helper";
import {Position} from "../position";
import {VirtualPosition} from "../virtual_position";
import {Indent} from "../pretty_printer/indent";
import {IColumn, IExpected, Join, Layout, MAX_ABAP_LINE, MAX_LINE, MAX_LIST, STEP} from "./_block_layout";
import {KeywordCase} from "./keyword_case";

export class BlockIndentationConf extends BasicRuleConfig {
  /** Checks the full format of the code, the other layout rules have to be switched off, see the description of the rule */
  public fullFormat?: boolean = false;
}

/** the place of a statement in the file, for the full format */
interface IPlace {
  /** the last token of the previous statement in the same chain, like "DATA: a TYPE i, b TYPE i." */
  previousInChain: AbstractToken | undefined;
  /** the end of the previous statement, if it is on the same line */
  previousOnLine: Position | undefined;
  /** the statement is a METHOD behind an ENDMETHOD */
  isNextMethod: boolean;
  /** the indentation of the statement or chain, undefined if it is not known */
  indent: number | undefined;
  /** the indentation of the part of the chain, undefined if there is no chain or if it is on one line */
  indentInChain: number | undefined;
  /** its TYPE and VALUE are in columns, it is a component of a structure or in a chain, and starts a line */
  hasColumn: boolean;
}

/** in front of these are as many blanks as needed for a column, they are replaced when all lines are known */
const COMMENT_MARK = "\uE000";
const TYPE_MARK = "\uE001";
const VALUE_MARK = "\uE002";
const PAIR_MARK = "\uE003";
/** in the order of the columns */
const MARKS = [TYPE_MARK, VALUE_MARK, PAIR_MARK, COMMENT_MARK];
const ANY_MARK = /[\uE000-\uE003]/g;

/** declarations that are not in a chain, only the ones with the same keyword have the same columns */
const DECLARATION = /^\s*(DATA|CLASS-DATA|CONSTANTS|STATICS|TYPES|FIELD-SYMBOLS):?\s+\S/i;

/** a part of the file, and the texts for it, the marks in them are replaced later */
interface IPiece {
  from: Position;
  to: Position;
  texts: string[];
  /** the text of the piece, depends on the texts */
  getText: () => string;
  getIssue: () => Issue | undefined;
}

/** the column makes the line too long */
interface ILimit extends IColumn {
  /** there is no place for a line break, so it is not in the column */
  isOut: boolean;
}

/** the new text of a statement */
interface IDraft extends IPiece {
  fixable: boolean;
  /** what can be in a column, the positions are indexes of the texts */
  columns: readonly {first: number, last: number}[];
  /** the same statement with these limits */
  limit: (limits: readonly ILimit[]) => IDraft | undefined;
}

interface IGap {
  text: string;
  problem: string | undefined;
  /** false if a comment or pragma is in the way */
  fixable: boolean;
}

export class BlockIndentation extends ABAPRule {
  private conf = new BlockIndentationConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "block_indentation",
      title: "Block indentation",
      shortDescription: `Checks that arguments are indented by one step, with the closing bracket at the start of a line`,
      extendedInformation: `For method calls, VALUE, NEW and the other constructor expressions. A longer name of a method or
variable moves no other line.

It contradicts the rules align_parameters, line_only_punc and in_statement_indentation, use either this rule or these.
Clean ABAP recommends another layout, see
https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#close-brackets-at-line-end

A bracket that is closed on the line where it is opened is not checked. For all others:
- nothing follows the opening bracket on its line, and each argument starts on a line of its own
- the arguments are indented by two blanks from the start of the line with the opening bracket
- EXPORTING, IMPORTING, CHANGING, RECEIVING and EXCEPTIONS are alone on their lines, their parameters are indented by four blanks
- the closing bracket is the first character of its line, in the column where the line with the opening bracket starts,
and the end of the statement follows it on the same line
- there is one blank on both sides of the "=" of an argument

These are arguments too: LET, BASE, FOR, WHERE of FOR, each row of a table, the operand of SWITCH, WHEN, ELSE, INIT and NEXT.

An argument can have more lines, for example a long calculation. These lines are not checked, the quick fix moves them
together with the argument.

At most one issue is reported per statement, the quick fix changes the whole statement.

The option fullFormat checks the full format of the code. There is one format and no options for its details, so code looks the
same everywhere. One step is always two blanks. In addition to the above:
- there is one statement per line, and the statements in a block are indented by one step
- a branch or section is in the column of the statement that it belongs to: ELSE of IF, CATCH and CLEANUP of TRY, WHEN of CASE,
and PUBLIC SECTION of CLASS
- in consecutive lines with the same indentation, these are in one column: comments behind the code, TYPE and VALUE of declarations,
TYPE of the parameters of METHODS, EVENTS and FORM, and the "=" of arguments and components, if these have a line of their own.
LIKE is in the column of TYPE. Declarations that are not in a chain are only in one column if they have the same keyword, like DATA.
One with more lines is not aligned and ends the column, like an empty line or a comment. The blanks of the column count for the
length of the line, so they can be the reason for a line break. Only for these there can be more
than one blank, so not in statements like "a = 1."
- keywords and pragmas are upper case and identifiers lower case, without exceptions
- comments start with a quotation mark, so a comment that starts with "*" is changed and indented, except for the ones that start
with *", *{, *} or *$, which are from tools
- there is one blank where the code has more than one, and none in front of the end of the statement
- there is one empty line between methods, and none in a statement, except between the parts of a chain. Everywhere else there is at
most one in a row, none at the start of the file, no blanks at the end of a line, and one line break at the end of the file
- the line breaks in the source do not matter, only the ones at comments. A statement is on one line if it has at most 100 characters
with its indentation, and otherwise it has line breaks at these places, from the outside to the inside, until the lines are short enough:
the clauses of the statement, AND, OR and EQUIV in conditions, the operators with the lowest priority in calculations and
concatenations, the parts of lists, and the additions of declarations and parameters, like WITH KEY, INITIAL SIZE, VALUE, READ-ONLY,
DEFAULT and OPTIONAL. So a line can be longer, for example because of a long literal
- the text of a string template is never split, as ABAP does not allow a line break there. The expressions in its curly brackets have
the layout of all others, so a long call in a template has a line for each parameter. A variable in front of the template is easier to read
- brackets in conditions and calculations, of subqueries, table expressions and THROW have the layout of the other brackets
- in a chain with more than one declaration, like "DATA: a TYPE i, b TYPE i.", each part starts a line, indented by one more step
for each BEGIN OF around it. The parts of other chains, like "CLEAR: a, b.", are on one line if they have at most 60 characters
- parameters, components, rows, key components, and the content of the brackets of all constructor expressions are on one line if they
have at most 60 characters. If they are longer, or if there is a comment in them, each one starts a line. So the code is read
from top to bottom. The same applies to the parameters of METHODS, EVENTS, FORM, PERFORM, CALL FUNCTION, CREATE OBJECT, RAISE and so on
- if there is more than one of the words like EXPORTING, they are never on one line. Each is alone on its line, with each parameter
on a line of its own
- if the fields of a SELECT, or the key components of READ and DELETE, have more than 60 characters, then each of them starts a line
- all other lines are indented by one step from the start of the statement or argument
- if the statement opens a block, like IF, LOOP, WHEN or CATCH, its other lines are indented by one more step, so they are not in the
column of the block. This does not apply to the content of a bracket, as the closing bracket separates it from the block

Native SQL, the content of macros, and statements with syntax errors are not changed.
The indentation, also of comments, is not checked in files with syntax errors.

This is the only layout rule that is needed with fullFormat. Switch off all others, some of them contradict it, and then the quick
fixes undo each other: align_parameters, align_pseudo_comments, align_type_expressions, colon_missing_space, contains_tab,
double_space, empty_line_in_statement, final_newline, in_statement_indentation, indentation, keep_single_parameter_on_one_line,
keyword_case, line_break_multiple_parameters, line_only_punc, max_one_method_parameter_per_line, max_one_statement,
newline_between_methods, sequential_blank, space_before_colon, space_before_dot, start_at_tab, whitespace_end`,
      tags: [RuleTag.SingleFile, RuleTag.Whitespace, RuleTag.Quickfix],
      badExample: `me->read( EXPORTING i_name  = l_name
          IMPORTING e_text  = DATA(l_text)
                    e_error = DATA(l_error) ).`,
      goodExample: `me->read(
  EXPORTING
    i_name = l_name
  IMPORTING
    e_text = DATA(l_text)
    e_error = DATA(l_error)
).

DATA(l_items) = VALUE t_items(
  ( id = 1 price = 2 )
  (
    id = 2
    price = 3
  )
).

l_text = me->reader(
  i_name = l_name
)->text(
  i_from = 1
  i_to = 2
).`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: BlockIndentationConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    if (this.conf.fullFormat === true) {
      return this.runFullFormat(file);
    }

    const issues: Issue[] = [];
    let rows: string[] | undefined = undefined;
    for (const statement of file.getStatements()) {
      if (statement.getFirstToken().getRow() === statement.getLastToken().getRow()) {
        continue;
      }
      rows = rows ?? file.getRawRows();
      const issue = this.checkStatement(file, rows, statement)?.getIssue();
      if (issue) {
        issues.push(issue);
      }
    }
    return issues;
  }

  private runFullFormat(file: ABAPFile): Issue[] {
    const rows = file.getRawRows();
    if (rows.some(r => /\r.|[\uE000-\uE003]/.test(r))) {
      return []; // not a line break, so the positions of the tokens are not reliable, or a mark of alignColumns
    }
    const statements = file.getStatements().filter(s => !(s.getFirstToken().getStart() instanceof VirtualPosition));
    // without a structure there is a syntax error, and the indentation is not known
    const indent = new Indent({strict: true, alignTryCatch: true, selectionScreenBlockIndentation: true});
    const indents = file.getStructure() === undefined ? [] : indent.getExpectedIndents(file);
    const expected = new Map<StatementNode, number>();
    statements.forEach((s, i) => {
      if (indents[i] > 0) {
        expected.set(s, indents[i] - 1);
      }
    });

    const code = statements.filter(s => !(s.get() instanceof Comment));
    const places = this.findPlaces(code, rows, expected);
    /** the line is in a statement, and the statement does not end on it */
    const inside: boolean[] = [];
    for (const [start, end] of this.findRanges(code)) {
      for (let row = start; row < end; row++) {
        inside[row] = true;
      }
    }

    const pieces: (IPiece | IDraft)[] = [];
    const keywordCase = new KeywordCase();
    for (const statement of code) {
      const type = statement.get();
      if (type instanceof Unknown || type instanceof NativeSQL || type instanceof MacroContent) {
        continue; // blanks can have a meaning
      }
      const draft = this.checkStatement(file, rows, statement, places.get(statement), keywordCase.findFixes(statement));
      if (draft) {
        pieces.push(draft);
      }
    }
    pieces.push(...this.checkComments(file, rows, statements, expected, inside));
    const ends = code.filter((s, i) => code[i + 1] && this.isNextMethod(s, code[i + 1])
      && s.getLastToken().getRow() < code[i + 1].getFirstToken().getRow()).map(s => s.getLastToken().getRow());
    pieces.push(...this.checkLines(file, rows, inside, new Set(ends)));
    this.alignColumns(rows, pieces);

    const issues = pieces.map(p => p.getIssue()).filter(i => i !== undefined);
    return issues.sort((a, b) => a.getStart().getRow() - b.getStart().getRow() || a.getStart().getCol() - b.getStart().getCol());
  }

  /** replaces the marks, the columns depend on all pieces, as these can change the length of a line */
  private alignColumns(rows: readonly string[], pieces: (IPiece | IDraft)[]) {
    const offsets = [0];
    rows.forEach((r, i) => offsets.push(offsets[i] + r.length + 1));
    const offset = (p: Position) => offsets[p.getRow() - 1] + p.getCol() - 1;

    pieces.sort((a, b) => offset(a.from) - offset(b.from) || offset(a.to) - offset(b.to));
    const raw = rows.join("\n");
    const limits = new Map<number, ILimit[]>();
    const columns = new Map<string, number[]>();
    let lines: string[] = [];
    let isChanged = true;
    while (isChanged) {
      let text = "";
      let end = 0;
      for (const piece of pieces) {
        text += raw.substring(end, offset(piece.from)) + piece.getText();
        end = offset(piece.to);
      }
      lines = (text + raw.substring(end)).split("\n");

      let aligned = lines;
      for (const mark of MARKS) {
        if (mark === COMMENT_MARK) {
          isChanged = this.limitColumns(lines, aligned, pieces, limits);
        }
        const found = this.findColumns(aligned, mark);
        columns.set(mark, found);
        aligned = aligned.map((l, i) => l.replace(mark, () => " ".repeat(found[i])));
      }
    }
    const blanks = lines.flatMap((l, i) => (l.match(ANY_MARK) ?? []).map(mark => columns.get(mark)![i]));

    let next = 0;
    for (const piece of pieces) {
      piece.texts = piece.texts.map(t => t.replace(ANY_MARK, () => " ".repeat(blanks[next++])));
    }
  }

  /** splits what is too long because of its column, "aligned" are the lines with the columns, true if a piece was changed */
  private limitColumns(lines: readonly string[], aligned: readonly string[], pieces: (IPiece | IDraft)[],
                       limits: Map<number, ILimit[]>): boolean {
    const marks = pieces.flatMap((p, piece) => p.texts.flatMap((t, text) => (t.match(ANY_MARK) ?? []).map(() => ({piece, text}))));
    const length = (line: string) => line.split(COMMENT_MARK)[0].trimEnd().length;
    const changed = new Set<number>();
    let next = 0;
    let isDone = false;
    lines.forEach((line, i) => {
      const found = line.match(ANY_MARK) ?? [];
      const mark = marks[next];
      next += found.length;
      if (found.length === 0 || found[0] === COMMENT_MARK) {
        isDone = false;
        return;
      }
      const single = length(line);
      const blanks = length(aligned[i]) - single;
      // only the first one, as the column of the lines around it can change
      if (isDone || blanks === 0 || single + blanks <= MAX_LINE) {
        return;
      }

      const piece = pieces[mark.piece];
      const column = "columns" in piece ? piece.columns.find(c => c.first < mark.text && c.last >= mark.text) : undefined;
      if (column === undefined) {
        return;
      }
      const before = limits.get(mark.piece) ?? [];
      const isTried = before.some(l => l.first === column.first);
      const isOut = isTried || single > MAX_LINE;
      if (isOut && single + blanks <= MAX_ABAP_LINE) {
        return; // it can not be split, so the line is longer
      }
      limits.set(mark.piece, [...before.filter(l => l.first !== column.first), {...column, blanks: isOut ? 0 : blanks, isOut}]);
      changed.add(mark.piece);
      isDone = true;
    });

    for (const index of changed) {
      const piece = pieces[index];
      pieces[index] = "limit" in piece ? piece.limit(limits.get(index)!) ?? piece : piece;
    }
    return changed.size > 0;
  }

  /** the number of blanks for the mark in each line, consecutive lines with the same indentation have the same column */
  private findColumns(lines: readonly string[], mark: string): number[] {
    const ret = lines.map(() => 0);
    // without a TYPE its column is empty, if there is a VALUE
    const position = (line: string | undefined) => {
      const found = line?.indexOf(mark) ?? -1;
      return found < 0 && mark === TYPE_MARK ? line?.indexOf(VALUE_MARK) ?? -1 : found;
    };
    const keyword = (line: string) => mark === TYPE_MARK || mark === VALUE_MARK
      ? line.match(DECLARATION)?.[1].toUpperCase() : undefined;
    for (let i = 0; i < lines.length; i++) {
      if (position(lines[i]) < 0) {
        continue;
      }
      const indent = this.indentation(lines[i]);
      let last = i;
      // the end of a block, or a branch, is not in the same column as the lines behind it
      let previous = i - 1;
      while (previous >= 0 && lines[previous].trim() === "") {
        previous--;
      }
      const isEnd = mark === COMMENT_MARK && previous >= 0 && this.indentation(lines[previous]) > indent;
      while (isEnd === false && position(lines[last + 1]) >= 0 && this.indentation(lines[last + 1]) === indent
          && keyword(lines[last + 1]) === keyword(lines[i])) {
        last++;
      }
      const widths = lines.slice(i, last + 1).map(position);
      const column = Math.max(...widths) + 1;
      widths.forEach((w, j) => ret[i + j] = column - w);
      i = last;
    }
    return ret;
  }

  private isNextMethod(previous: StatementNode | undefined, statement: StatementNode): boolean {
    return previous?.get() instanceof Statements.EndMethod && statement.get() instanceof Statements.MethodImplementation;
  }

  private findChains(statements: readonly StatementNode[]): StatementNode[][] {
    const chains = new Map<string, StatementNode[]>();
    for (const statement of statements) {
      const colon = statement.getColon()?.getStart();
      if (colon === undefined || colon instanceof VirtualPosition) {
        continue;
      }
      const key = colon.getRow() + "," + colon.getCol();
      const chain = chains.get(key);
      if (chain) {
        chain.push(statement);
      } else {
        chains.set(key, [statement]);
      }
    }
    return [...chains.values()];
  }

  /** the first and last line of all statements and chains */
  private findRanges(statements: readonly StatementNode[]): [number, number][] {
    const ret: [number, number][] = statements.map(s => [s.getFirstToken().getRow(), s.getLastToken().getRow()]);
    for (const chain of this.findChains(statements)) {
      ret.push([chain[0].getFirstToken().getRow(), chain[chain.length - 1].getLastToken().getRow()]);
    }
    return ret;
  }

  private findPlaces(statements: readonly StatementNode[], rows: readonly string[], expected: ReadonlyMap<StatementNode, number>) {
    const ret = new Map<StatementNode, IPlace>();
    let previous: Position | undefined = undefined;
    let previousType: StatementNode | undefined = undefined;
    for (const statement of statements) {
      ret.set(statement, {
        previousInChain: undefined,
        previousOnLine: previous?.getRow() === statement.getFirstToken().getRow() ? previous : undefined,
        isNextMethod: this.isNextMethod(previousType, statement),
        indent: expected.get(statement),
        indentInChain: undefined,
        hasColumn: this.isDeclaration(statement),
      });
      previous = statement.getLastToken().getEnd();
      previousType = statement;
    }

    for (const chain of this.findChains(statements)) {
      const row = chain[0].getFirstToken().getRow();
      const oneLine = this.isOnOneLine(chain, rows);
      const indent = expected.get(chain[0]) ?? this.indentation(rows[row - 1]);
      let steps = 1;
      let last: AbstractToken | undefined = undefined;
      for (const statement of chain) {
        if (Indent.isEndOfStructure(statement)) {
          steps = Math.max(1, steps - 1);
        }
        const place: IPlace = ret.get(statement)!;
        place.previousInChain = last;
        place.indentInChain = oneLine ? undefined : indent + steps * STEP;
        if (Indent.isBeginOfStructure(statement)) {
          steps++;
        }
        last = statement.getLastToken();
      }
    }
    return ret;
  }

  /** more than one declaration is never on one line, other chains are if they are short */
  private isOnOneLine(chain: readonly StatementNode[], rows: readonly string[]): boolean {
    if (chain.some(s => s.get() instanceof Unknown || s.get() instanceof Statements.ExecSQL)) {
      return chain[0].getFirstToken().getRow() === chain[chain.length - 1].getLastToken().getRow(); // not valid, so it stays
    }
    let last: AbstractToken = chain[0].getColon()!;
    let length = 0;
    for (const statement of chain) {
      const tokens = statement.getTokens().filter(t => !(t instanceof Pragma));
      const start = tokens.findIndex(t => t.getStart().isAfter(chain[0].getColon()!.getStart()));
      if (start < 0) {
        continue;
      } else if (this.rawText(rows, last.getEnd(), tokens[start].getStart()).trim() !== "") {
        return false; // a comment
      }
      last = tokens[tokens.length - 1];
      if (chain.length > 1) {
        length += tokens.slice(start).reduce((sum, t) => sum + t.getStr().length + 1, 0);
        const layout = this.findLayout(statement, tokens, true, start, rows, 0);
        if (length > MAX_LIST || layout.expected.some(e => e.line !== undefined)) {
          return false;
        }
      }
    }
    return chain.length === 1 || this.isDefinition(chain[0]) === false;
  }

  /** the statements that declare something */
  private isDefinition(statement: StatementNode): boolean {
    const type = statement.get();
    return this.isDeclaration(statement)
      || Indent.isBeginOfStructure(statement)
      || type instanceof Statements.TypeEnumBegin
      || type instanceof Statements.MethodDef
      || type instanceof Statements.Events
      || type instanceof Statements.Aliases
      || type instanceof Statements.InterfaceDef
      || type instanceof Statements.InterfaceDeferred
      || type instanceof Statements.ClassDeferred
      || type instanceof Statements.Parameter
      || type instanceof Statements.SelectOption
      || type instanceof Statements.Tables;
  }

  /** the position of VALUE in a declaration */
  private findValue(statement: StatementNode, tokens: readonly AbstractToken[]): number {
    const value = statement.findFirstExpression(Expressions.Value)?.getFirstToken();
    return tokens.findIndex((t, i) => t === value
      || (/^VALUE$/i.test(t.getStr())
      && /^IS$/i.test(tokens[i + 1]?.getStr() ?? "")
      && /^INITIAL$/i.test(tokens[i + 2]?.getStr() ?? "")));
  }

  private isDeclaration(statement: StatementNode): boolean {
    const type = statement.get();
    return type instanceof Statements.Type
      || type instanceof Statements.TypeEnum
      || type instanceof Statements.Data
      || type instanceof Statements.ClassData
      || type instanceof Statements.Static
      || type instanceof Statements.Constant
      || type instanceof Statements.FieldSymbol;
  }

  private checkComments(file: ABAPFile, rows: readonly string[], statements: readonly StatementNode[],
                        expected: ReadonlyMap<StatementNode, number>, inside: readonly boolean[]): IPiece[] {
    const pieces: IPiece[] = [];
    let previous: StatementNode | undefined = undefined;
    /** the statement that follows, for each comment */
    const next = new Map<StatementNode, StatementNode | undefined>();
    let following: StatementNode | undefined = undefined;
    for (const statement of [...statements].reverse()) {
      if (statement.get() instanceof Comment) {
        next.set(statement, following);
      } else {
        following = statement;
      }
    }

    for (const statement of statements) {
      if (!(statement.get() instanceof Comment)) {
        previous = statement;
        continue;
      }
      const token = statement.getFirstToken();
      const row = token.getRow();
      const after = next.get(statement);
      const text = this.formatComment(token.getStr());
      if (inside[row] === true || text.startsWith("\"") === false
          || this.isOtherLanguage(previous) || this.isOtherLanguage(after)) {
        continue;
      }

      // the column of the token is not correct if there are blanks behind the comment
      const end = rows[row - 1].trimEnd().length;
      const before = rows[row - 1].substring(0, end - token.getStr().length);
      const code = before.trimEnd();
      let blanks = 1;
      let message = "Use one blank in front of the comment, or more to align it with the lines around it";
      if (code === "") {
        const block = expected.get(statement);
        if (block === undefined) {
          continue;
        }
        // in front of ELSE, ENDIF and so on, a comment can be about the block or about the statement that follows
        const outer = after ? expected.get(after) : undefined;
        blanks = outer !== undefined && outer < block && before.length === outer ? outer : block;
        message = `Indent the comment to column ${blanks + 1}`;
      }
      if (text !== token.getStr()) {
        message = "Start the comment with a quotation mark";
      }
      pieces.push(this.buildPiece(file, rows, new Position(row, code.length + 1), new Position(row, end + 1),
                                  (code === "" ? " ".repeat(blanks) : COMMENT_MARK) + text, message, token));
    }
    return pieces;
  }

  /** a piece without statements */
  private buildPiece(file: ABAPFile, rows: readonly string[], from: Position, to: Position, text: string, message: string,
                     token?: AbstractToken): IPiece {
    const piece: IPiece = {
      from,
      to,
      texts: [text],
      getText: () => piece.texts[0],
      getIssue: () => {
        if (this.rawText(rows, from, to) === piece.texts[0]) {
          return undefined;
        }
        const fix = EditHelper.replaceRange(file, from, to, piece.texts[0]);
        return token
          ? Issue.atToken(file, token, message, this.getMetadata().key, this.conf.severity, fix)
          : Issue.atRange(file, from, to, message, this.getMetadata().key, this.conf.severity, fix);
      },
    };
    return piece;
  }

  /** a comment that starts with "*" gets a quotation mark instead, so it can be indented */
  private formatComment(comment: string): string {
    if (/^\*(?!["{}$])/.test(comment) === false) {
      return comment; // also the comments of tools: interfaces of function modules, modifications and enhancements
    }
    // not ABAP Doc or a pseudo comment
    return "\"" + (/^\*[!#@]/.test(comment) ? " " : "") + comment.substring(1);
  }

  private isOtherLanguage(statement: StatementNode | undefined): boolean {
    const type = statement?.get();
    return type instanceof NativeSQL || type instanceof MacroContent;
  }

  /** blanks at the end of lines, and empty lines, the ones in statements are checked with the statement */
  private checkLines(file: ABAPFile, rows: readonly string[], inside: readonly boolean[], methodEnds: ReadonlySet<number>): IPiece[] {
    const pieces: IPiece[] = [];
    const add = (start: Position, end: Position, text: string, message: string) => {
      pieces.push(this.buildPiece(file, rows, start, end, text, message));
    };

    const trimmed = rows.map(r => r.trimEnd());
    let last = rows.length - 1;
    while (last >= 0 && trimmed[last] === "") {
      last--;
    }
    if (last < 0) {
      return [];
    }

    for (let i = 0; i < last; i++) {
      if (inside[i + 1] === true) {
        continue;
      }
      if (methodEnds.has(i + 1) && trimmed[i + 1] !== "") {
        add(new Position(i + 1, trimmed[i].length + 1), new Position(i + 1, rows[i].replace(/\r$/, "").length + 1), this.newline(rows),
            "Use one empty line between methods");
      } else if (trimmed[i] === "" && (i === 0 || trimmed[i - 1] === "")) {
        let next = i;
        while (trimmed[next] === "") {
          next++;
        }
        add(new Position(i + 1, 1), new Position(next + 1, 1), "", "Use at most one empty line, and none at the start");
        i = next - 1;
      } else if (rows[i].replace(/\r$/, "") !== trimmed[i]) {
        add(new Position(i + 1, trimmed[i].length + 1), new Position(i + 1, rows[i].replace(/\r$/, "").length + 1), "",
            "Remove the blanks at the end of the line");
      }
    }

    if (rows.length !== last + 2 || rows[last + 1] !== "" || rows[last].replace(/\r$/, "") !== trimmed[last]) {
      add(new Position(last + 1, trimmed[last].length + 1), new Position(rows.length, rows[rows.length - 1].length + 1),
          this.newline(rows), "End the file with one line break");
    }
    return pieces;
  }

  private newline(rows: readonly string[]): string {
    return rows[0].endsWith("\r") ? "\r\n" : "\n";
  }

  /** "place" and "cased" are for the full format */
  private checkStatement(file: ABAPFile, rows: readonly string[], statement: StatementNode, place?: IPlace,
                         cased?: ReadonlyMap<AbstractToken, string>, limits: readonly ILimit[] = []): IDraft | undefined {
    const colon = statement.getColon();
    const all = statement.getTokens().filter(t => !(t instanceof Pragma));
    // the tokens in front of the colon belong to all statements of the chain
    let tokens = colon === undefined ? all : all.filter(t => t.getStart().isAfter(colon.getStart()));
    let start = 0;
    if (colon && place && place.previousInChain === undefined && all.length === tokens.length) {
      return undefined; // nothing in front of the colon, so it is not valid
    } else if (colon && place && tokens.length > 1) {
      const front = place.previousInChain ? [place.previousInChain] : [...all.slice(0, all.length - tokens.length), colon];
      start = front.length;
      tokens = [...front, ...tokens];
    }
    if (tokens.length < 2 || tokens.some(t => t.getStart() instanceof VirtualPosition)) {
      return undefined;
    }

    const indent = place?.indentInChain ?? place?.indent ?? this.indentation(rows[tokens[0].getRow() - 1]);
    let prefix = 0;
    if (place && place.indentInChain === undefined && place.previousInChain === undefined) {
      // the first one is on the line of the keyword, like "DATA: a TYPE i."
      tokens.slice(0, start).forEach((t, i) => {
        const isJoined = i === 0 || t === colon || t.getStart().equals(tokens[i - 1].getEnd());
        prefix += t.getStr().length + (isJoined ? 0 : 1) + (t === colon ? 1 : 0);
      });
    }
    const layout = this.findLayout(statement, tokens, place !== undefined, start, rows, indent, prefix, limits);
    if (place === undefined && layout.expected.every(e => e.line === undefined)) {
      return undefined;
    }
    if (place && start > 0) {
      if (place.indentInChain === undefined) {
        layout.expected[start].join = {blanks: 1, type: Join.KeepComment};
      } else {
        layout.expected[start].line = {blanks: place.indentInChain};
      }
      if (start > 1 && /\w$/.test(tokens[start - 2].getStr())) {
        layout.expected[start - 1].join = {blanks: 0, type: Join.KeepComment};
      }
    }

    const newline = this.newline(rows);
    const lead = this.checkLead(rows, tokens[0], newline, place);
    /** the text in front of each token, and the tokens */
    const texts: string[] = [lead.text];
    const strs = tokens.map((t, i) => i < tokens.length - 1 ? cased?.get(t) ?? t.getStr() : t.getStr());
    /** the indentation of the line that the token is on, after the fix */
    const indents: number[] = [lead.indent];
    /** the number of columns that the token moves */
    const moved: number[] = [lead.indent - this.indentation(rows[tokens[0].getRow() - 1])];
    let column = tokens[0].getCol() - 1 + moved[0];

    const hasColumn = place !== undefined && place.hasColumn;
    let fixable = true;
    const befores: string[] = [""];
    const problems: (string | undefined)[] = [lead.problem];

    for (let i = 1; i < tokens.length; i++) {
      const before = this.rawText(rows, tokens[i - 1].getEnd(), tokens[i].getStart());
      const gap = place
        ? this.checkGapFull(before, layout, i, indents, moved, newline, tokens[i], statement.get() instanceof MacroCall)
        : this.checkGap(before, layout, i, indents, moved, newline, tokens[i]);
      befores.push(before);
      fixable = fixable && gap.fixable;

      const lastLine = gap.text.substring(gap.text.lastIndexOf("\n") + 1);
      if (gap.text.includes("\n")) {
        column = lastLine.length;
        indents.push(this.indentation(lastLine));
      } else {
        column += tokens[i - 1].getStr().length + lastLine.length;
        indents.push(indents[i - 1]);
      }
      let columns = column - (tokens[i].getCol() - 1);
      if (columns !== 0 && layout.partOf[i] === i) {
        // an argument from the middle of a line, its other lines must not end up to the left of it
        columns = Math.max(columns, column + STEP - this.leftmostLine(tokens, layout, i));
      }
      moved.push(columns);

      // the name is in front of TYPE, and can be "type" too
      const isType = hasColumn && gap.text === " " && i > (colon ? start : start + 1)
        && /^(TYPE|LIKE)$/i.test(tokens[i].getStr()) && texts.includes(TYPE_MARK) === false;
      texts.push(isType ? TYPE_MARK : gap.text);
      problems.push(gap.problem);
    }

    const isSplit = (first: number, last: number) => texts.slice(first + 1, last + 1).some(t => t.includes("\n"));
    if (place) {
      const value = hasColumn ? this.findValue(statement, tokens) : -1;
      const typed = texts.indexOf(TYPE_MARK);
      if (value > 0 && typed > value) {
        texts[typed] = " "; // the other way around, so it does not fit the columns
      } else if (value > 0 && texts[value] === " ") {
        texts[value] = VALUE_MARK;
      }
      if (hasColumn && isSplit(start, tokens.length - 2)) {
        // with more than one line it is not in the columns
        texts.forEach((t, i) => texts[i] = t === TYPE_MARK || t === VALUE_MARK ? " " : t);
      }
      for (const {first, last} of layout.parameters) {
        // behind the name, which can be "type" or "VALUE(type)" too
        const type = texts.findIndex((t, i) => i > first && t !== "");
        if (texts[first].includes("\n") && isSplit(first, last) === false && texts[type] === " " && /^(TYPE|LIKE)$/i.test(tokens[type].getStr())) {
          texts[type] = TYPE_MARK;
        }
      }
      for (const {name, operator, end} of layout.pairs) {
        // it has a line of its own, also after the fix, like in gofmt a value with more lines is not in the column
        if (texts[name].includes("\n") && texts[operator] === " " && isSplit(name, end) === false) {
          texts[operator] = PAIR_MARK;
        }
      }
      for (const {first, last} of limits.filter(l => l.isOut)) {
        texts.forEach((t, i) => texts[i] = i > first && i <= last ? t.replace(/[\uE001-\uE003]/, " ") : t);
      }
      texts.forEach((t, i) => {
        if (t === TYPE_MARK || t === VALUE_MARK || t === PAIR_MARK) {
          problems[i] = `Align "${tokens[i].getStr()}" with the lines around it`;
        }
      });
    }

    const draft: IDraft = {
      from: lead.from,
      to: tokens[tokens.length - 1].getStart(),
      // without a fix the statement stays as it is, and its lines have no columns
      texts: fixable ? texts : texts.map(t => t.replace(ANY_MARK, " ")),
      fixable,
      columns: [
        ...hasColumn ? [{first: start, last: tokens.length - 2}] : [],
        ...layout.parameters,
        ...layout.pairs.map(p => ({first: p.name, last: p.end})),
      ],
      limit: l => this.checkStatement(file, rows, statement, place, cased, l),
      getText: () => fixable
        ? draft.texts.map((t, i) => i === 0 ? t : strs[i - 1] + t).join("")
        : this.rawText(rows, lead.from, tokens[tokens.length - 1].getStart()),
      getIssue: () => this.buildIssue(file, tokens, strs, befores, problems, draft, place !== undefined),
    };
    return draft;
  }

  private buildIssue(file: ABAPFile, tokens: readonly AbstractToken[], strs: readonly string[], befores: readonly string[],
                     problems: readonly (string | undefined)[], draft: IDraft, full: boolean): Issue | undefined {
    const {texts} = draft;
    let problem = problems[0] ? {token: tokens[0], message: problems[0]} : undefined;
    let firstChange = problem ? 0 : Infinity;
    let lastChange = 0;
    tokens.forEach((token, i) => {
      if (i > 0 && texts[i] !== befores[i]) {
        const message = problems[i] ?? (full ? `Format the lines or comments in front of "${token.getStr()}"` : undefined);
        problem = problem ?? (message ? {token, message} : undefined);
        firstChange = Math.min(firstChange, i);
        lastChange = i;
      } else if (i > 0 && problems[i] && draft.fixable === false) {
        problem = problem ?? {token, message: problems[i]!};
      }
      if (strs[i] !== token.getStr()) {
        problem = problem ?? {token, message: `Write "${token.getStr()}" as "${strs[i]}"`};
        firstChange = Math.min(firstChange, i);
        lastChange = i + 1;
      }
    });
    if (problem === undefined || (draft.fixable && firstChange === Infinity)) {
      return undefined;
    }

    let fix: IEdit | undefined = undefined;
    if (draft.fixable) {
      let text = texts[firstChange];
      for (let i = firstChange + 1; i <= lastChange; i++) {
        text += strs[i - 1] + texts[i];
      }
      const from = firstChange === 0 ? draft.from : tokens[firstChange - 1].getEnd();
      fix = EditHelper.replaceRange(file, from, tokens[lastChange].getStart(), text);
    }
    return Issue.atToken(file, problem.token, problem.message, this.getMetadata().key, this.conf.severity, fix);
  }

  private findLayout(statement: StatementNode, tokens: readonly AbstractToken[], full: boolean, start: number,
                     rows: readonly string[], indent: number, prefix = 0, columns: readonly IColumn[] = []): Layout {
    const gaps = full ? tokens.map((t, i) => i > 0 ? this.rawText(rows, tokens[i - 1].getEnd(), t.getStart()) : "") : [];
    return new Layout(statement, tokens, full, start, gaps, indent, prefix, columns);
  }

  /** the text in front of the first token of a statement */
  private checkLead(rows: readonly string[], token: AbstractToken, newline: string, place: IPlace | undefined) {
    const row = rows[token.getRow() - 1];
    const before = row.substring(0, token.getCol() - 1);
    const current = this.indentation(row);
    const keep = {from: token.getStart(), text: "", indent: current, problem: undefined};
    if (place === undefined || place.previousInChain) {
      return keep;
    }

    const indent = place.indent ?? current;
    if (before.trim() === "") {
      const text = " ".repeat(indent);
      return {
        from: new Position(token.getRow(), 1),
        text,
        indent,
        problem: text === before || place.indent === undefined ? undefined : `Indent "${token.getStr()}" to column ${indent + 1}`,
      };
    } else if (place.previousOnLine && before.substring(place.previousOnLine.getCol() - 1).trim() === "") {
      return {
        from: place.previousOnLine,
        text: newline.repeat(place.isNextMethod ? 2 : 1) + " ".repeat(indent),
        indent,
        problem: `Start a new line at "${token.getStr()}"`,
      };
    }
    return keep;
  }

  private checkGap(before: string, layout: Layout, i: number, indents: readonly number[], moved: readonly number[],
                   newline: string, token: AbstractToken): IGap {
    const {line, join} = layout.expected[i];
    if (line) {
      return this.startLine(before, this.lineIndent(line, indents), newline, token);
    } else if (join) {
      return this.joinLine(before, join, token);
    } else if (before.includes("\n")) {
      return this.moveLine(before, moved[layout.partOf[i] ?? 0], newline, token);
    }
    return {text: before, problem: undefined, fixable: true};
  }

  private checkGapFull(before: string, layout: Layout, i: number, indents: readonly number[], moved: readonly number[],
                       newline: string, token: AbstractToken, isMacro: boolean): IGap {
    if (isMacro) { // blanks can have a meaning, only move it together with its first line
      return before.includes("\n")
        ? this.moveLine(before, moved[0], newline, token)
        : {text: before, problem: undefined, fixable: true};
    }

    const line = layout.expected[i].line;
    const isJoined = before.includes("\n") && before.trim() === "";
    const join = layout.expected[i].join ?? (isJoined ? {blanks: 1, type: Join.KeepComment} : undefined);
    const isEnd = i === layout.expected.length - 1;
    let gap: IGap;
    if (line) {
      gap = this.startLine(before, this.lineIndent(line, indents), newline, token);
    } else if (before.includes("\n") && (join === undefined || (join.type === Join.KeepComment && before.trim() !== ""))) {
      // all other lines are indented by one step from the start of the statement or argument
      const start = i < layout.start ? 0 : layout.start;
      const open = layout.partOf[i] ?? start;
      const indent = isEnd ? indents[start] : indents[open] + layout.findSteps(open) * STEP;
      gap = this.startLine(before, indent, newline, token);
    } else {
      // blanks are optional in some places, so none are added
      gap = this.joinLine(before, join ?? {blanks: before === "" ? 0 : 1, type: Join.KeepComment}, token);
    }

    // the marks for the columns are replaced later, so if this is a problem is not known yet
    const isNextInChain = i === 1 && layout.start === 1;
    gap.text = this.formatComments(gap.text, newline, isEnd || token.getStr() === ")", isEnd, isNextInChain);
    return gap;
  }

  /** comments, pragmas and empty lines between two tokens */
  private formatComments(text: string, newline: string, isClosing: boolean, isEnd: boolean, keepEmpty: boolean): string {
    if (text.trim() === "" && text.includes("\n") === false) {
      return text;
    }
    const lines = text.split(/\r?\n/);
    const last = lines.length > 1 ? lines.pop()! : undefined;

    // pragmas, and a comment behind them
    const comment = lines[0].indexOf("\"");
    const pragmas = comment >= 0 ? lines[0].substring(0, comment) : lines[0];
    let first = pragmas.split(/\s+/).filter(p => p !== "").map(p => " " + p.toUpperCase()).join("");
    if (comment >= 0) {
      first += COMMENT_MARK + lines[0].substring(comment).trimEnd();
    }
    if (last === undefined) {
      return first + (isEnd || /\s$/.test(text) === false ? "" : " ");
    }

    const indent = this.indentation(last) + (isClosing ? STEP : 0);
    const middle = lines.slice(1)
      .map(l => l.startsWith("*") ? this.formatComment(l) : l)
      .map(l => l.trim() === "" || l.startsWith("*") ? l.trimEnd() : " ".repeat(indent) + l.trim())
      .filter((l, i, list) => l !== "" || (keepEmpty && (i === 0 || list[i - 1] !== "")));
    return [first, ...middle, last].join(newline);
  }

  private lineIndent(line: NonNullable<IExpected["line"]>, indents: readonly number[]): number {
    return "blanks" in line ? line.blanks : indents[line.open] + line.steps * STEP;
  }

  /** the smallest indentation of the other lines of an argument, without the ones that have a place of their own */
  private leftmostLine(tokens: readonly AbstractToken[], layout: Layout, part: number): number {
    let ret = Infinity;
    for (let i = part + 1; i < tokens.length; i++) {
      if (layout.partOf[i] === part
          && layout.expected[i].line === undefined
          && layout.expected[i].join === undefined
          && tokens[i].getRow() !== tokens[i - 1].getEnd().getRow()) {
        ret = Math.min(ret, tokens[i].getCol() - 1);
      }
    }
    return ret;
  }

  private startLine(before: string, indent: number, newline: string, token: AbstractToken): IGap {
    const lines = before.split(/\r?\n/);
    const last = lines.pop()!;
    if (lines.length === 0) {
      // a pragma can be between the tokens, it stays where it is
      return {
        text: before.trimEnd() + newline + " ".repeat(indent),
        problem: `Start a new line at "${token.getStr()}"`,
        fixable: true,
      };
    } else if (this.indentation(last) === indent) {
      return {text: before, problem: undefined, fixable: true};
    }
    return {
      text: this.indentLines(lines, last, indent, newline),
      problem: `Indent "${token.getStr()}" to column ${indent + 1}`,
      fixable: true,
    };
  }

  private joinLine(before: string, join: {blanks: number, type: Join}, token: AbstractToken): IGap {
    const sameLine = before.includes("\n") === false;
    const onlyBlanks = before.trim() === "";
    if (before === " ".repeat(join.blanks)
        || (onlyBlanks === false && (sameLine || join.type === Join.KeepComment))
        || (sameLine && join.type === Join.SameLine)) {
      return {text: before, problem: undefined, fixable: true};
    }
    let problem = `Use ${join.blanks === 1 ? "one blank" : "no blanks"} in front of "${token.getStr()}"`;
    if (join.type === Join.SameLine) {
      problem = `Move "${token.getStr()}" behind the closing bracket`;
    }
    return {
      text: onlyBlanks ? " ".repeat(join.blanks) : before,
      problem,
      fixable: onlyBlanks,
    };
  }

  /** a line inside of an argument, it keeps its distance to the start of the argument */
  private moveLine(before: string, columns: number, newline: string, token: AbstractToken): IGap {
    if (columns === 0) {
      return {text: before, problem: undefined, fixable: true};
    }
    const lines = before.split(/\r?\n/);
    const last = lines.pop()!;
    // a multiplication in the first column is a comment
    const indent = Math.max(token.getStr().startsWith("*") ? 1 : 0, this.indentation(last) + columns);
    return {text: this.indentLines(lines, last, indent, newline), problem: undefined, fixable: true};
  }

  /** the lines between two tokens are empty, comments or pragmas */
  private indentLines(lines: readonly string[], last: string, indent: number, newline: string): string {
    const blanks = " ".repeat(indent);
    const moved = lines.map((line, i) => {
      if (i === 0 || line.trim() === "" || line.startsWith("*")) {
        return line;
      }
      return blanks + line.trimStart();
    });
    return [...moved, blanks + last.trimStart()].join(newline);
  }

  private indentation(line: string): number {
    return line.length - line.trimStart().length;
  }

  private rawText(rows: readonly string[], start: Position, end: Position): string {
    if (start.getRow() === end.getRow()) {
      return rows[start.getRow() - 1].substring(start.getCol() - 1, end.getCol() - 1);
    }
    return [
      rows[start.getRow() - 1].substring(start.getCol() - 1),
      ...rows.slice(start.getRow(), end.getRow() - 1),
      rows[end.getRow() - 1].substring(0, end.getCol() - 1),
    ].join("\n");
  }

}
