import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";

export class PreferLengthKeywordConf extends BasicRuleConfig {
}

export class PreferLengthKeyword extends ABAPRule {
  private conf = new PreferLengthKeywordConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "prefer_length_keyword",
      title: "Prefer LENGTH keyword",
      shortDescription: `Prefer LENGTH keyword over parenthesized length specifications.`,
      extendedInformation: `Report an issue when old-style parenthesized length specifications are used instead of the LENGTH keyword.`,
      tags: [RuleTag.Styleguide, RuleTag.SingleFile],
      badExample: `DATA: met(1) TYPE c.`,
      goodExample: `DATA: met TYPE c LENGTH 1.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: PreferLengthKeywordConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];

    for (const s of file.getStatements()) {
      if (s.get() instanceof Statements.Form) {
        continue;
      }

      for (const lengthNode of s.findAllExpressions(Expressions.ConstantFieldLength)) {
        const message = "Prefer LENGTH keyword over parenthesized length specification";
        issues.push(
          Issue.atPosition(
            file,
            lengthNode.getFirstToken().getStart(),
            message,
            this.getMetadata().key,
            this.conf.severity,
          ),
        );
      }
    }

    return issues;
  }
}
