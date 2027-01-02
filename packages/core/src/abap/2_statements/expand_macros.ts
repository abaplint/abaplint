import * as Statements from "./statements";
import * as Expressions from "./expressions";
import * as Tokens from "../1_lexer/tokens";
import {MacroContent, Comment, Unknown, MacroCall, MacroRecursion} from "./statements/_statement";
import {StatementNode} from "../nodes/statement_node";
import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {TokenNode} from "../nodes/token_node";
import {ABAPRelease, LanguageVersion} from "../../version";
import {StatementParser} from "./statement_parser";
import {MemoryFile} from "../../files/memory_file";
import {Lexer} from "../1_lexer/lexer";
import {VirtualPosition} from "../../virtual_position";
import {IRegistry} from "../../_iregistry";
import {Program} from "../../objects/program";
import {IFile} from "../../files/_ifile";
import {Position} from "../../position";

interface IMacro {
  statements: StatementNode[];
  filename?: string;
  end?: Position;
}

class Macros {
  private readonly macros: {[index: string]: IMacro[]} = {};

  public constructor(globalMacros: readonly string[]) {
    for (const m of globalMacros) {
      this.macros[m.toUpperCase()] = [{statements: []}];
    }
  }

  public addMacro(name: string, contents: StatementNode[], filename: string, end: Position): void {
    const key = name.toUpperCase();
    const definitions = this.macros[key] ??= [];
    definitions.push({statements: contents, filename, end});
  }

  public get(name: string, filename: string, position: Position): IMacro | undefined {
    const definitions = this.macros[name.toUpperCase()];
    if (definitions === undefined || definitions.length === 1 || definitions[0].filename === undefined) {
      return definitions?.[0];
    }

    // A class macro include is visible before the implementation, regardless of file order.
    // An inline definition takes over only for subsequent calls in its own file.
    let include: IMacro | undefined;
    for (let i = definitions.length - 1; i >= 0; i--) {
      const def = definitions[i];
      if (def.filename === filename && def.end?.isBefore(position)) {
        return def;
      } else if (def.filename !== filename && def.filename?.endsWith(".clas.macros.abap")) {
        include ??= def;
      }
    }
    return include ?? definitions[0];
  }

  public listMacroNames(): string[] {
    return Object.keys(this.macros);
  }
}

export class ExpandMacros {
  private readonly macros: Macros;
  private readonly globalMacros: readonly string[];
  private readonly release: ABAPRelease;
  private readonly languageVersion: LanguageVersion;
  private readonly reg?: IRegistry;

  // "reg" must be supplied if there are cross object macros via INCLUDE
  public constructor(globalMacros: readonly string[], release: ABAPRelease, reg?: IRegistry,
                     languageVersion: LanguageVersion = LanguageVersion.Normal) {
    this.macros = new Macros(globalMacros);
    this.release = release;
    this.languageVersion = languageVersion;
    this.globalMacros = globalMacros;
    this.reg = reg;
  }

  public listMacroNames(): string[] {
    return this.macros.listMacroNames();
  }

  public find(statements: StatementNode[], file: IFile, clear = true, includePath: Set<string> = new Set()) {
    let nameToken: AbstractToken | undefined = undefined;
    let name = "";
    let start: Position | undefined = undefined;
    let contents: StatementNode[] = [];

    const macroReferences = this.reg?.getMacroReferences();
    if (clear) {
      macroReferences?.clear(file.getFilename());
    }

    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      const type = statement.get();

      if (type instanceof Statements.Define) {
        // todo, will this break if first token is a pragma?
        nameToken = statement.getTokens()[1];
        // the name can contain dashes, "DEFINE ins-lg."
        name = statement.findDirectExpression(Expressions.MacroName)?.concatTokens() ?? nameToken.getStr();
        start = statement.getFirstToken().getStart();
        contents = [];
      } else if (type instanceof Statements.Include) {
        const includeName = statement.findDirectExpression(Expressions.IncludeName)?.concatTokens();
        // todo, this does not take function module includes into account
        const prog = this.reg?.getObject("PROG", includeName) as Program | undefined;
        if (prog) {
          prog.parse(this.release, this.globalMacros, this.reg, this.languageVersion);
          const includeMainFile = prog.getMainABAPFile();
          // an include that is already on the current include path is not walked again
          if (includeMainFile && includePath.has(includeMainFile.getFilename()) === false) {
            includePath.add(includeMainFile.getFilename());
            // slow, this copies everything,
            this.find([...includeMainFile.getStatements()], includeMainFile, false, includePath);
            includePath.delete(includeMainFile.getFilename());
          }
        }
      } else if (nameToken) {
        if (type instanceof Statements.EndOfDefinition) {
          this.macros.addMacro(name, contents, file.getFilename(), statement.getLastToken().getEnd());
          macroReferences?.addDefinition({filename: file.getFilename(), token: nameToken}, start!, statement.getLastToken().getEnd());

          nameToken = undefined;
        } else if (!(type instanceof Comment)) {
          statements[i] = new StatementNode(new MacroContent()).setChildren(this.tokensToNodes(statement.getTokens()));
          contents.push(statements[i]);
        }
      }
    }
  }

  public handleMacros(statements: readonly StatementNode[], file: IFile,
                      seen: ReadonlySet<string> = new Set()): {statements: StatementNode[], containsUnknown: boolean} {
    const result: StatementNode[] = [];
    let containsUnknown = false;

    const macroReferences = this.reg?.getMacroReferences();

    for (const statement of statements) {
      const type = statement.get();
      if (type instanceof Unknown || type instanceof MacroCall) {
        const macroName = ExpandMacros.findName(statement.getTokens());
        const macro = macroName && this.macros.get(macroName, file.getFilename(), statement.getFirstToken().getStart());
        if (macroName && macro) {
          const filename = macro.filename;
          if (filename) {
            macroReferences?.addReference({
              filename: filename,
              token: statement.getFirstToken(),
            });
          }

          result.push(new StatementNode(new MacroCall(), statement.getColon()).setChildren(this.tokensToNodes(statement.getTokens())));

          if (!seen.has(macroName.toUpperCase())) {
            const expanded = this.expandContents(macro.statements, statement);
            const nextSeen = new Set(seen).add(macroName.toUpperCase());
            const handled = this.handleMacros(expanded, file, nextSeen);
            for (const e of handled.statements) {
              result.push(e);
            }
            if (handled.containsUnknown === true) {
              containsUnknown = true;
            }
          } else {
            const node = new StatementNode(new MacroRecursion(), statement.getColon());
            result.push(node.setChildren(this.tokensToNodes(statement.getTokens())));
          }

          continue;
        } else {
          containsUnknown = true;
        }
      }
      result.push(statement);
    }

    return {statements: result, containsUnknown};
  }

  //////////////

  private expandContents(contents: StatementNode[], statement: StatementNode): readonly StatementNode[] {
    if (contents.length === 0) {
      return [];
    }

    let str = "";
    for (const c of contents) {
      let concat = c.concatTokens();
      if (c.getTerminator() === ",") {
        // workaround for chained statements
        concat = concat.replace(/,$/, ".");
      }
      str += concat + "\n";
    }

    const inputs = this.buildInput(statement);
    let i = 1;
    for (const input of inputs) {
      const search = "&" + i;
      const reg = new RegExp(search, "g");
      // a function replacement: "$`" and "$'" in the argument are text, not patterns
      str = str.replace(reg, () => input);
      i++;
    }

    const file = new MemoryFile("expand_macros.abap.prog", str);
    const lexerResult = new Lexer().run(file, statement.getFirstToken().getStart());

    const result = new StatementParser(this.release, this.reg, this.languageVersion).run([lexerResult], this.macros.listMacroNames());
    return result[0].statements;
  }

  private buildInput(statement: StatementNode): string[] {
    const result: string[] = [];
    const tokens = statement.getTokens();

    let build = "";
    // skip the macro name, it can consist of several tokens, "ins-lg"
    const first = Math.max(ExpandMacros.findNameLength(tokens), 1);
    for (let i = first; i < tokens.length - 1; i++) {
      const now = tokens[i];
      let next: AbstractToken | undefined = tokens[i + 1];
      if (i + 2 === tokens.length) {
        next = undefined; // dont take the punctuation
      }

      // argh, macros is a nightmare
      let end = now.getStart();
      if (end instanceof VirtualPosition) {
        end = new VirtualPosition(end, end.vrow, end.vcol + now.getStr().length);
      } else {
        end = now.getEnd();
      }

      if (next && next.getStart().equals(end)) {
        build += now.getStr();
      } else {
        build += now.getStr();
        result.push(build);
        build = "";
      }
    }

    return result;
  }

  public static findName(tokens: readonly AbstractToken[]): string | undefined {
    return this.scanName(tokens).name;
  }

  /** number of leading tokens that make up the macro name, including pragmas before it */
  private static findNameLength(tokens: readonly AbstractToken[]): number {
    return this.scanName(tokens).length;
  }

  private static scanName(tokens: readonly AbstractToken[]): {name: string | undefined, length: number} {
    let macroName: string | undefined = undefined;
    let previous: AbstractToken | undefined = undefined;
    let length = 0;
    for (const i of tokens) {
      // the name tokens must touch, a token on the next line is never part of the name,
      // even if it starts at the column where the previous line ends, "clear_it:\n        a,"
      if (previous && (previous.getEnd().getRow() !== i.getStart().getRow()
          || previous.getEnd().getCol() !== i.getStart().getCol())) {
        break;
      } else if (i instanceof Tokens.Identifier || i.getStr() === "-") {
        if (macroName === undefined) {
          macroName = i.getStr();
        } else {
          macroName += i.getStr();
        }
      } else if (i instanceof Tokens.Pragma) {
        length++;
        continue;
      } else {
        break;
      }
      previous = i;
      length++;
    }
    return {name: macroName, length};
  }

  private tokensToNodes(tokens: readonly AbstractToken[]): TokenNode[] {
    const ret: TokenNode[] = [];

    for (const t of tokens) {
      ret.push(new TokenNode(t));
    }

    return ret;
  }

}