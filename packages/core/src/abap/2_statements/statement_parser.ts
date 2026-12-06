import * as Statements from "./statements";
import * as Expressions from "./expressions";
import * as Tokens from "../1_lexer/tokens";
import {ABAPRelease, LanguageVersion} from "../../version";
import {IFile} from "../../files/_ifile";
import {TokenNode, StatementNode} from "../nodes";
import {ArtifactsABAP} from "../artifacts";
import {Combi} from "./combi";
import {Unknown, Empty, Comment, NativeSQL, IStatement} from "./statements/_statement";
import {IStatementResult} from "./statement_result";
import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {IABAPLexerResult} from "../1_lexer/lexer_result";
import {ExpandMacros} from "./expand_macros";
import {Pragma} from "../1_lexer/tokens";
import {IRegistry} from "../../_iregistry";
import {IStatementRunnable} from "./statement_runnable";
import {reclassifySelect} from "./_select_reclassify";
import {Position} from "../../position";

export const STATEMENT_MAX_TOKENS = 20000;
// each operator nests the matching of Source one level deeper, "a && a && ..." exceeds the default
// call stack of node at about 950 operators on a first parse, the longest found in real code is about 450
export const STATEMENT_MAX_OPERATORS = 700;

const OPERATORS = new Set(["&&", "&", "*", "/", "**", "DIV", "MOD"]);

/** counts the operators of arithmetic and string expressions in the tokens of a statement */
export function countOperators(tokens: readonly AbstractToken[]): number {
  let count = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token instanceof Tokens.WPlusW || token instanceof Tokens.WDashW) {
      count++;
    } else if (token instanceof Tokens.Dash && tokens[i - 1]?.getStr().toUpperCase() === "BIT") {
      // "BIT-AND", "BIT-OR" and "BIT-XOR" are lexed as three tokens
      count++;
    } else if (token instanceof Tokens.Identifier && OPERATORS.has(token.getStr().toUpperCase())) {
      count++;
    }
  }
  return count;
}

// a system refuses a statement longer than 28 kilobytes, "The length of the current statement is greater
// than the allowed maximum length of 28 kilobytes", measured here on the condensed statement
export const STATEMENT_MAX_LENGTH = 28000;

/** the length of the condensed statement: the tokens joined with one blank where the source has whitespace,
 * pragmas left out, as StatementNode.concatTokens( ) - stops counting at STATEMENT_MAX_LENGTH + 1 */
export function statementLength(tokens: readonly AbstractToken[]): number {
  let length = 0;
  let prev: AbstractToken | undefined;
  for (const token of tokens) {
    if (token instanceof Tokens.Pragma) {
      continue;
    }
    length += token.getStr().length;
    if (prev !== undefined
        && (prev.getRow() !== token.getRow() || prev.getCol() + prev.getStr().length !== token.getCol())) {
      length++;
    }
    if (length > STATEMENT_MAX_LENGTH) {
      return length;
    }
    prev = token;
  }
  return length;
}

const EMPTY_PRAGMAS: readonly AbstractToken[] = Object.freeze([]);

class StatementMap {
  // this also serves as container for statement matcher singletons,
  private readonly map: {[index: string]: {statement: IStatement, matcher?: IStatementRunnable}[]};

  public constructor() {
    this.map = {};

    for (const stat of ArtifactsABAP.getStatements()) {
      const f = stat.getMatcher().first();
      if (f.length === 0) {
        throw new Error("StatementMap, first must have contents");
      }
      for (const first of f) {
        if (this.map[first]) {
          this.map[first].push({statement: stat});
        } else {
          this.map[first] = [{statement: stat}];
        }
      }
    }
  }

  public lookup(str: string): readonly {statement: IStatement, matcher: IStatementRunnable}[] {
    const res = this.map[str.toUpperCase()];
    if (res === undefined) {
      return [];
    }
    if (res[0].matcher === undefined) {
      for (const r of res) {
        r.matcher = r.statement.getMatcher();
      }
    }
    return res as readonly {statement: IStatement, matcher: IStatementRunnable}[];
  }
}

class WorkArea {
  public readonly file: IFile;
  public tokens: readonly AbstractToken[];
  public statements: StatementNode[];

  public constructor(file: IFile, tokens: readonly AbstractToken[]) {
    this.file = file;
    this.tokens = tokens;
    this.statements = [];
  }

  public addUnknown(pre: AbstractToken[], post: AbstractToken[], colon: AbstractToken | undefined) {
    const st = new StatementNode(new Unknown(), colon);
    st.setChildren(this.tokensToNodes(pre, post));
    this.statements.push(st);
  }

  public toResult(): IStatementResult {
    return {file: this.file, tokens: this.tokens, statements: this.statements};
  }

  private tokensToNodes(tokens1: AbstractToken[], tokens2: AbstractToken[]): TokenNode[] {
    const ret: TokenNode[] = [];

    for (const t of tokens1) {
      ret.push(new TokenNode(t));
    }
    for (const t of tokens2) {
      ret.push(new TokenNode(t));
    }

    return ret;
  }
}

export class StatementParser {
  private static map: StatementMap;
  private readonly release: ABAPRelease;
  private readonly languageVersion: LanguageVersion;
  private readonly reg?: IRegistry;
  private readonly skipProcedureBodies: boolean;

  public constructor(release: ABAPRelease, reg?: IRegistry,
                     languageVersion: LanguageVersion = LanguageVersion.Normal, skipProcedureBodies = false) {
    if (!StatementParser.map) {
      StatementParser.map = new StatementMap();
    }
    this.release = release;
    this.languageVersion = languageVersion;
    this.reg = reg;
    this.skipProcedureBodies = skipProcedureBodies;
  }

  /** input is one full object */
  public run(input: readonly IABAPLexerResult[], globalMacros: readonly string[]): IStatementResult[] {
    const macros = new ExpandMacros(globalMacros, this.release, this.reg, this.languageVersion);

    const wa = input.map(i => new WorkArea(i.file, i.tokens));

    for (const w of wa) {
      this.process(w);
      this.categorize(w);
      macros.find(w.statements, w.file);
    }

    for (const w of wa) {
      const res = macros.handleMacros(w.statements, w.file);
      w.statements = res.statements;
      if (res.containsUnknown === true) {
        this.lazyUnknown(w);
      }
      this.nativeSQL(w);
    }

    return wa.map(w => w.toResult());
  }

  // todo, refactor, remove method here and only have in WorkArea class
  private tokensToNodes(tokens: readonly AbstractToken[]): TokenNode[] {
    const ret: TokenNode[] = [];

    for (const t of tokens) {
      ret.push(new TokenNode(t));
    }

    return ret;
  }

// tries to split Unknown statements by newlines, when adding/writing a new statement
// in an editor, adding the statement terminator is typically the last thing to do
// note: this will not work if the second statement is a macro call, guess this is okay
  private lazyUnknown(wa: WorkArea) {
    const result: StatementNode[] = [];

    for (let statement of wa.statements) {
      // dont use CALL METHOD, when executing lazy, it easily gives a Move for the last statement if lazy logic is evaluated
      if (statement.get() instanceof Unknown) {
        const concat = statement.concatTokens().toUpperCase();
        if (concat.startsWith("CALL METHOD ") === false
            && concat.startsWith("RAISE EXCEPTION TYPE ") === false
            && concat.startsWith("READ TABLE ") === false
            && concat.startsWith("LOOP AT ") === false
            && concat.startsWith("SELECT SINGLE ") === false
            && concat.startsWith("CALL FUNCTION ") === false) {
          for (const {first, second} of this.buildSplits(statement.getTokens())) {
            if (second.length === 1) {
              continue; // probably punctuation
            }
            const s = this.categorizeStatement(new StatementNode(new Unknown()).setChildren(this.tokensToNodes(second)));
            if (!(s.get() instanceof Unknown) && !(s.get() instanceof Empty)) {
              result.push(new StatementNode(new Unknown()).setChildren(this.tokensToNodes(first)));
              statement = s;
              break;
            }
          }
        }
      }
      result.push(statement);
    }

    wa.statements = result;
  }

  private buildSplits(tokens: readonly AbstractToken[]): {first: AbstractToken[], second: AbstractToken[]}[] {
    const res: {first: AbstractToken[], second: AbstractToken[]}[] = [];
    const before: AbstractToken[] = [];
    let prevRow = tokens[0].getRow();

    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].getRow() !== prevRow) {
        res.push({first: [...before], second: [...tokens].splice(i)});
      }
      prevRow = tokens[i].getRow();
      before.push(tokens[i]);
    }

    return res;
  }

  private nativeSQL(wa: WorkArea) {
    let sql = false;

    for (let i = 0; i < wa.statements.length; i++) {
      const statement = wa.statements[i];
      const type = statement.get();
      if (type instanceof Statements.ExecSQL
          || (type instanceof Statements.MethodImplementation && statement.findDirectExpression(Expressions.Language))) {
        sql = true;
      } else if (sql === true) {
        if (type instanceof Statements.EndExec
            || type instanceof Statements.EndMethod) {
          sql = false;
        } else {
          wa.statements[i] = new StatementNode(new NativeSQL()).setChildren(this.tokensToNodes(statement.getTokens()));

          if (statement.concatTokens().toUpperCase().endsWith("ENDMETHOD.")) {
            const tokens = statement.getTokens();
            const startTokens = this.tokensToNodes(tokens.slice(tokens.length - 2, tokens.length));
            const endTokens = this.tokensToNodes(tokens.slice(0, tokens.length - 2));
            wa.statements[i] = new StatementNode(new NativeSQL()).setChildren(endTokens);
            const item = new StatementNode(new Statements.EndMethod()).setChildren(startTokens);
            wa.statements.splice(i + 1, 0, item);
            sql = false;
          }
        }
      }
    }
  }

// for each statement, run statement matchers to figure out which kind of statement it is
  private categorize(wa: WorkArea) {
    if (this.skipProcedureBodies === true) {
      this.categorizeSkipBodies(wa);
      return;
    }

    const result: StatementNode[] = [];
    for (const statement of wa.statements) {
      result.push(this.categorizeStatement(statement));
    }
    wa.statements = result;
  }

  /** as categorize, but the statements and comments between METHOD/FORM/FUNCTION and their end statement are dropped,
   * for dependencies, where only the definitions are used. The source is assumed to be without syntax errors */
  private categorizeSkipBodies(wa: WorkArea) {
    const result: StatementNode[] = [];
    let inMacro = false;
    let end: {word: string, statement: new () => IStatement} | undefined = undefined;
    let bodyStart: Position | undefined = undefined;
    const bodies: {start: Position, end: Position}[] = [];

    for (const statement of wa.statements) {
      const first = statement.getFirstToken().getStr().toUpperCase();
      if (end !== undefined) {
        if (first === end.word) {
          const categorized = this.categorizeStatement(statement);
          if (categorized.get() instanceof end.statement) {
            result.push(categorized);
            bodies.push({start: bodyStart!, end: categorized.getFirstToken().getStart()});
            end = undefined;
          }
        }
        continue;
      }

      const categorized = this.categorizeStatement(statement);
      result.push(categorized);
      const type = categorized.get();
      if (type instanceof Statements.Define) {
        inMacro = true;
      } else if (type instanceof Statements.EndOfDefinition) {
        inMacro = false;
      } else if (inMacro === true) {
        continue;
      } else if (type instanceof Statements.MethodImplementation) {
        // AMDP bodies are left to nativeSQL()
        if (categorized.findDirectExpression(Expressions.Language) === undefined) {
          end = {word: "ENDMETHOD", statement: Statements.EndMethod};
        }
      } else if (type instanceof Statements.Form) {
        end = {word: "ENDFORM", statement: Statements.EndForm};
      } else if (type instanceof Statements.FunctionModule) {
        end = {word: "ENDFUNCTION", statement: Statements.EndFunction};
      }
      if (end !== undefined) {
        bodyStart = categorized.getLastToken().getEnd();
      }
    }

    wa.statements = result;
    if (bodies.length > 0) {
      wa.tokens = this.dropBodyTokens(wa.tokens, bodies);
    }
  }

  /** removes the tokens of the skipped bodies from the file tokens, so they are not kept in memory.
   * Comparing positions also removes the colons of chained statements, which are not part of the statements' tokens.
   * Tokens and bodies are both in source order */
  private dropBodyTokens(tokens: readonly AbstractToken[],
                         bodies: readonly {start: Position, end: Position}[]): AbstractToken[] {
    const result: AbstractToken[] = [];
    let i = 0;
    for (const token of tokens) {
      const start = token.getStart();
      while (i < bodies.length && start.isBefore(bodies[i].end) === false) {
        i++;
      }
      if (i < bodies.length && start.isBefore(bodies[i].start) === false) {
        continue;
      }
      result.push(token);
    }
    return result;
  }

  private categorizeStatement(input: StatementNode) {
    let statement = input;

    const length = input.getChildren().length;
    const lastToken = input.getLastToken();
    const isPunctuation = lastToken instanceof Tokens.Punctuation;

    if (length === 1 && isPunctuation) {
      const tokens = statement.getTokens();
      statement = new StatementNode(new Empty()).setChildren(this.tokensToNodes(tokens));
    } else if (statement.get() instanceof Unknown) {
      if (length > STATEMENT_MAX_TOKENS) {
        // matching an invalid statement this long takes minutes and gigabytes of heap, give up, parser_error reports it
        statement = input;
      } else if (length > STATEMENT_MAX_OPERATORS && countOperators(input.getTokens()) > STATEMENT_MAX_OPERATORS) {
        // matching would exceed the call stack, give up, parser_error reports it
        statement = input;
      } else if (statementLength(input.getTokens()) > STATEMENT_MAX_LENGTH) {
        // longer than a system accepts, parser_error reports it
        statement = input;
      } else if (isPunctuation) {
        statement = this.match(statement);
      } else if (length === 1 && lastToken instanceof Pragma) {
        // special case, everything crashes if StatementNodes doesnt have children
        statement = new StatementNode(new Empty(), undefined, [lastToken])
          .setChildren(this.tokensToNodes([lastToken]));
      }
    }

    return statement;
  }

  private removePragma(tokens: readonly AbstractToken[]): {tokens: AbstractToken[], pragmas: readonly AbstractToken[]} {
    let hasPragma = false;
    // skip the last token as it is the punctuation
    for (let i = 0; i < tokens.length - 1; i++) {
      if (tokens[i] instanceof Tokens.Pragma) {
        hasPragma = true;
        break;
      }
    }
    if (hasPragma === false) {
      return {tokens: tokens.slice(0, tokens.length - 1), pragmas: EMPTY_PRAGMAS};
    }

    const result: AbstractToken[] = [];
    const pragmas: AbstractToken[] = [];
    for (let i = 0; i < tokens.length - 1; i++) {
      const t = tokens[i];
      if (t instanceof Tokens.Pragma) {
        pragmas.push(t);
      } else {
        result.push(t);
      }
    }

    return {tokens: result, pragmas: pragmas};
  }

  private match(statement: StatementNode): StatementNode {
    const tokens = statement.getTokens();
    const {tokens: filtered, pragmas} = this.removePragma(tokens);
    if (filtered.length === 0) {
      return new StatementNode(new Empty()).setChildren(this.tokensToNodes(tokens));
    }

    for (const st of StatementParser.map.lookup(filtered[0].getStr())) {
      const match = Combi.run(st.matcher, filtered, this.release, this.languageVersion);
      if (match) {
        const last = tokens[tokens.length - 1];
        match.push(new TokenNode(last));
        const matched = new StatementNode(st.statement, statement.getColon(), pragmas).setChildren(match);
        return reclassifySelect(matched, st.statement, pragmas);
      }
    }
    // next try the statements without specific keywords
    for (const st of StatementParser.map.lookup("")) {
      const match = Combi.run(st.matcher, filtered, this.release, this.languageVersion);
      if (match) {
        const last = tokens[tokens.length - 1];
        match.push(new TokenNode(last));
        const matched = new StatementNode(st.statement, statement.getColon(), pragmas).setChildren(match);
        return reclassifySelect(matched, st.statement, pragmas);
      }
    }

    return statement;
  }

// takes care of splitting tokens into statements, also handles chained statements
// statements are split by "," or "."
// additional colons/chaining after the first colon are ignored
  private process(wa: WorkArea) {
    let add: AbstractToken[] = [];
    let pre: AbstractToken[] = [];
    let colon: AbstractToken | undefined = undefined;
    // inside EXEC SQL and an AMDP body a colon reads a host variable, ":lv_a",
    // and is not the chaining marker; recognized here because nativeSQL() runs
    // afterwards and can only re-wrap what this has already cut
    let native = false;
    let chainComma = false;

    for (let token of wa.tokens) {
      if (token instanceof Tokens.Comment) {
        wa.statements.push(new StatementNode(new Comment()).setChildren(this.tokensToNodes([token])));
        continue;
      }

      if (chainComma === true && add.length === 0) {
        token = this.whitespaceBefore(token);
      }
      chainComma = false;

      add.push(token);

      const str = token.getStr();
      if (str.length === 1) {
        if (str === ".") {
          native = this.nativeAfter(native, add, colon);
          wa.addUnknown(pre, add, colon);
          add = [];
          pre = [];
          colon = undefined;
        } else if (str === "," && pre.length > 0) {
          wa.addUnknown(pre, add, colon);
          add = [];
          chainComma = true;
        } else if (str === ":" && colon === undefined && native === false) {
          colon = token;
          add.pop(); // do not add colon token to statement
          pre.push(...add);
          add = [];
        } else if (str === ":" && native === false) {
          add.pop(); // do not add colon token to statement
        }
      }
    }

    if (add.length > 0) {
      wa.addUnknown(pre, add, colon);
    }
  }

  /** a comma separating chained statements acts as whitespace, same as the lexer
   * handles the chain colon, eg. the "(" in "WRITE: / 'a',(10) b." starts its
   * statement and is lexed without whitespace before */
  private whitespaceBefore(token: AbstractToken): AbstractToken {
    if (token instanceof Tokens.ParenLeft) {
      return new Tokens.WParenLeft(token.getStart(), token.getStr());
    } else if (token instanceof Tokens.ParenLeftW) {
      return new Tokens.WParenLeftW(token.getStart(), token.getStr());
    }
    return token;
  }

  /** whether the statement that just ended opens or closes a region where a
   * colon belongs to the statement rather than chaining it */
  private nativeAfter(native: boolean, tokens: readonly AbstractToken[], colon: AbstractToken | undefined): boolean {
    // a pragma sits between the closing keyword and the period, so it is left
    // out before the last word is read: "ENDEXEC ##NEEDED." closes the region
    const words = tokens.filter(t => !(t instanceof Tokens.Pragma)).map(t => t.getStr().toUpperCase());
    // a native body usually arrives as one blob terminated by its own closing
    // keyword, so the terminator is the word before the period
    if (words[words.length - 2] === "ENDEXEC" || words[words.length - 2] === "ENDMETHOD") {
      return false;
    }
    if (colon !== undefined) {
      // a fragment of a chain cannot OPEN a region: it is only part of a
      // statement, and taking "DATA: lv_a TYPE i, exec sql." for one would
      // turn chaining off for the rest of the file
      return native;
    }
    if (words[0] === "EXEC" && words[1] === "SQL") {
      return true;
    }
    // "BY DATABASE" as well as LANGUAGE, and not LANGUAGE alone: a method
    // may be NAMED language
    if (words[0] === "METHOD"
        && words.includes("BY")
        && words.includes("DATABASE")
        && words.includes("LANGUAGE")) {
      return true;
    }
    return native;
  }
}
