import * as Statements from "../abap/2_statements/statements";
import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {Comment} from "../abap/2_statements/statements/_statement";
import {Position} from "../position";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";

export class AbapdocHtmlTagConf extends BasicRuleConfig {
}

const ALLOWED = new Set(["p", "em", "strong", "ul", "ol", "li", "br", "h1", "h2", "h3"]);

export class AbapdocHtmlTag extends ABAPRule {

  private conf = new AbapdocHtmlTagConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "abapdoc_html_tag",
      title: "Unsupported HTML tag in ABAP Doc",
      shortDescription: `Reports tag-like tokens in ABAP Doc which are not ABAP Doc HTML tags.`,
      extendedInformation: `ABAP Doc is parsed as HTML, a field symbol or a placeholder written as <name> is an
unsupported and unclosed tag, the system warns and the rendered documentation drops the word.

Supported tags are p, em, strong, ul, ol, li, br, h1, h2 and h3, also as closing tags and with attributes.

Write &lt;name&gt; to show the angle brackets. A "<" which is not followed by a letter, like "a < b", is not reported.

Checks ABAP Doc inside class definitions and interfaces, and the ABAP Doc block directly in front of
CLASS ... DEFINITION and INTERFACE.`,
      tags: [RuleTag.SingleFile],
      badExample: `INTERFACE zif_foo PUBLIC.
  "! Returns the <name> of the selected row
  METHODS name RETURNING VALUE(result) TYPE string.
ENDINTERFACE.`,
      goodExample: `INTERFACE zif_foo PUBLIC.
  "! Returns the &lt;name&gt; of the selected row
  METHODS name RETURNING VALUE(result) TYPE string.
ENDINTERFACE.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: AbapdocHtmlTagConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];

    let definition = false;
    // the ABAP Doc lines in front of a CLASS ... DEFINITION or INTERFACE, its header
    let header: AbstractToken[] = [];
    for (const statement of file.getStatements()) {
      const type = statement.get();
      if (type instanceof Statements.ClassDefinition || type instanceof Statements.Interface) {
        for (const token of header) {
          issues.push(...this.checkToken(file, token));
        }
        header = [];
        definition = true;
        continue;
      } else if (type instanceof Statements.EndClass || type instanceof Statements.EndInterface) {
        definition = false;
        continue;
      }
      const isAbapDoc = type instanceof Comment && statement.getFirstToken().getStr().startsWith(`"!`);
      if (definition === false) {
        header = isAbapDoc ? [...header, statement.getFirstToken()] : [];
      } else if (isAbapDoc) {
        issues.push(...this.checkToken(file, statement.getFirstToken()));
      }
    }

    return issues;
  }

  private checkToken(file: ABAPFile, token: AbstractToken): Issue[] {
    const issues: Issue[] = [];
    const str = token.getStr();
    // a name with a namespace prefix, like <html:style> or <layout:GridData>, is a tag too
    const regex = /<\/?([a-zA-Z_][\w.-]*(?::[a-zA-Z_][\w.-]*)?)(\s[^<>]*)?\/?>/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(str)) !== null) {
      const name = match[1];
      if (ALLOWED.has(name.toLowerCase())) {
        continue;
      }
      const row = token.getStart().getRow();
      const col = token.getStart().getCol() + match.index;
      const start = new Position(row, col);
      const end = new Position(row, col + match[0].length);
      const message = `HTML tag <${name}> is not supported in ABAP Doc, write &lt;${name}&gt;`;
      issues.push(Issue.atRange(file, start, end, message, this.getMetadata().key, this.conf.severity));
    }
    return issues;
  }

}
