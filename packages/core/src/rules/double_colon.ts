import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";

export class DoubleColonConf extends BasicRuleConfig {
}

export class DoubleColon extends ABAPRule {

  private conf = new DoubleColonConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "double_colon",
      title: "Double colon",
      shortDescription: `Checks for double colons in chained statements, all statements are checked.`,
      tags: [RuleTag.SingleFile],
      badExample: `DATA: : bar TYPE c.`,
      goodExample: `DATA: bar TYPE c.`,
    };
  }

  private getMessage(): string {
    return "Double colon";
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: DoubleColonConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile) {
    const issues: Issue[] = [];

    // the statement parser keeps the first colon of a chained statement and
    // discards additional colons, so the extra colons are only visible in
    // the file tokens
    let colonCount = 0;
    for (const token of file.getTokens()) {
      if (token.getStr() === ":") {
        colonCount++;
      }
    }
    if (colonCount < 2) {
      return issues;
    }

    // colons which are not double colons: the chaining colon of a statement,
    // and colons kept as part of a statement, eg. host variables in native SQL
    const known = new Set<string>();
    const chaining = new Set<string>();
    for (const statement of file.getStatements()) {
      const colon = statement.getColon();
      if (colon !== undefined) {
        const key = colon.getRow() + ":" + colon.getCol();
        known.add(key);
        chaining.add(key);
      }
      for (const token of statement.getTokens()) {
        if (token.getStr() === ":") {
          known.add(token.getRow() + ":" + token.getCol());
        }
      }
    }

    let chained = false;
    for (const token of file.getTokens()) {
      const str = token.getStr();
      if (str === ".") {
        chained = false;
      } else if (str === ":") {
        const key = token.getRow() + ":" + token.getCol();
        if (known.has(key)) {
          if (chaining.has(key)) {
            chained = true;
          }
        } else if (chained === true) {
          const issue = Issue.atToken(file, token, this.getMessage(), this.getMetadata().key, this.conf.severity);
          issues.push(issue);
        } else {
          // the first colon of a statement, not kept by the parser,
          // eg. in macro contents or in incomplete statements
          chained = true;
        }
      }
    }

    return issues;
  }

}
