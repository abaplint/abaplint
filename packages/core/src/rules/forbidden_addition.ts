import * as Statements from "../abap/2_statements/statements";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {Issue} from "../issue";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {IRegistry} from "../_iregistry";
import {Lexer} from "../abap/1_lexer/lexer";
import {MemoryFile} from "../files/memory_file";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {ExpressionNode, StatementNode, TokenNodeRegex} from "../abap/nodes";

export interface IForbiddenAddition {
  /** The abaplint statement name the addition is forbidden in, case insensitive, spaces, underscores and dashes
   * are ignored, so "CALL FUNCTION", "CallFunction" and "call_function" are the same.
   * Use "*" to forbid the addition in every statement */
  statement: string;
  /** The forbidden addition, one or more keywords as written in ABAP, case insensitive,
   * eg. "PARTIALLY IMPLEMENTED" or "PARAMETER-TABLE" */
  addition: string;
  /** Optional explanation, appended to the issue message */
  reason?: string;
  /** Optional list of file regex filename patterns this entry does not apply to, case insensitive */
  exclude?: string[];
}

export class ForbiddenAdditionConf extends BasicRuleConfig {
  /** List of forbidden additions */
  public additions: IForbiddenAddition[] = [];
}

type Flat = {token: AbstractToken, upper: string, keyword: boolean};

type Entry = {
  /** undefined = every statement */
  statement: unknown,
  words: string[],
  message: string,
  exclude: RegExp[],
};

export class ForbiddenAddition extends ABAPRule {

  private conf = new ForbiddenAdditionConf();
  private entries: Entry[] = [];

  public getMetadata(): IRuleMetadata {
    return {
      key: "forbidden_addition",
      title: "Forbidden Addition",
      shortDescription: `Forbid use of specified additions in specified statements.`,
      extendedInformation: `Nothing is reported unless additions are configured.

Where forbidden_statement forbids a whole statement, this rule forbids one addition of a statement that is otherwise allowed,
eg. "PARTIALLY IMPLEMENTED" in INTERFACES, "DEFAULT IGNORE" in METHODS or "IN UPDATE TASK" in CALL FUNCTION.

"statement" is the abaplint statement name, the class names in
https://github.com/abaplint/abaplint/tree/main/packages/core/src/abap/2_statements/statements,
compared case insensitive, ignoring spaces, underscores and dashes. "*" matches every statement.

"addition" is matched against the tokens of the statement, not against its text: the words must follow each other as keywords,
whitespace, line breaks and case do not matter, and identifiers, literals and comments never match,
so forbidding "EVENTS" does not report a variable named events.

A statement name that does not exist or an empty addition is a configuration error, it is not ignored.

Each part of a chained statement is checked as a separate statement.`,
      tags: [RuleTag.SingleFile],
      badExample: `* with "additions": [{"statement": "InterfaceDef", "addition": "PARTIALLY IMPLEMENTED"}]
INTERFACES zif_foo PARTIALLY IMPLEMENTED.`,
      goodExample: `* with "additions": [{"statement": "InterfaceDef", "addition": "PARTIALLY IMPLEMENTED"}]
INTERFACES zif_foo.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ForbiddenAdditionConf): void {
    this.conf = conf;
    if (this.conf.additions === undefined) {
      this.conf.additions = [];
    }
  }

  public initialize(reg: IRegistry) {
    super.initialize(reg);

    const byName = new Map<string, unknown>();
    for (const [name, value] of Object.entries(Statements)) {
      byName.set(ForbiddenAddition.normalize(name), value);
    }

    this.entries = [];
    for (const a of this.conf.additions) {
      const name = typeof a.statement === "string" ? a.statement.trim() : "";
      let statement: unknown = undefined;
      if (name !== "*") {
        statement = byName.get(ForbiddenAddition.normalize(name));
        if (name === "" || statement === undefined) {
          throw new Error(`forbidden_addition: Unknown statement "${name}"`);
        }
      }

      const addition = typeof a.addition === "string" ? a.addition.trim().replace(/\s+/g, " ") : "";
      const words = new Lexer().run(new MemoryFile("forbidden_addition.prog.abap", addition)).tokens
        .map(t => t.getStr().toUpperCase());
      if (words.length === 0) {
        throw new Error(`forbidden_addition: Empty addition for statement "${name}"`);
      }

      const exclude = (a.exclude ?? []).map(pattern => {
        try {
          return new RegExp(pattern, "i");
        } catch {
          throw new Error(`forbidden_addition: Invalid regular expression "${pattern}"`);
        }
      });

      let message = "Addition \"" + addition + "\" is forbidden";
      if (name !== "*") {
        message += " in \"" + name + "\"";
      }
      if (a.reason !== undefined && a.reason.trim() !== "") {
        message += ": " + a.reason.trim();
      }

      this.entries.push({statement, words, message, exclude});
    }

    return this;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const entries = this.entries.filter(e => e.exclude.some(r => r.test(file.getFilename())) === false);
    if (entries.length === 0) {
      return [];
    }

    const ret: Issue[] = [];
    for (const s of file.getStatements()) {
      const relevant = entries.filter(e => e.statement === undefined || e.statement === s.get().constructor);
      if (relevant.length === 0) {
        continue;
      }

      const flat: Flat[] = [];
      this.flatten(s, flat);

      for (const e of relevant) {
        for (const start of this.find(flat, e.words)) {
          const first = flat[start].token;
          const last = flat[start + e.words.length - 1].token;
          ret.push(Issue.atRange(file, first.getStart(), last.getEnd(), e.message, this.getMetadata().key, this.conf.severity));
        }
      }
    }

    return ret;
  }

  /** the tokens of the statement in source order, keywords and punctuation flagged, identifiers and literals not */
  private flatten(node: StatementNode | ExpressionNode, flat: Flat[]): void {
    for (const child of node.getChildren()) {
      if (child instanceof ExpressionNode) {
        this.flatten(child, flat);
      } else {
        const token = child.getFirstToken();
        flat.push({token, upper: token.getStr().toUpperCase(), keyword: !(child instanceof TokenNodeRegex)});
      }
    }
  }

  /** start indexes of every non overlapping occurrence of the words as consecutive keywords */
  private find(flat: readonly Flat[], words: readonly string[]): number[] {
    const ret: number[] = [];
    for (let i = 0; i + words.length <= flat.length; i++) {
      let match = true;
      for (let j = 0; j < words.length; j++) {
        if (flat[i + j].keyword === false || flat[i + j].upper !== words[j]) {
          match = false;
          break;
        }
      }
      if (match === true) {
        ret.push(i);
        i += words.length - 1;
      }
    }
    return ret;
  }

  private static normalize(name: string): string {
    return name.toLowerCase().replace(/[\s_-]/g, "");
  }

}
