/* eslint-disable max-len */
import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ABAPObject} from "../objects/_abap_object";
import {Position} from "../position";
import {VirtualPosition} from "../virtual_position";
import {methodReferences, positionKey} from "./_type_lookup";

export class StaticCallViaInstanceConf extends BasicRuleConfig {
  /** Allow in test class includes */
  public allowInTestclassIncludes?: boolean = false;
}

export class StaticCallViaInstance extends ABAPRule {

  private conf = new StaticCallViaInstanceConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "static_call_via_instance",
      title: "Static call via instance variable",
      shortDescription: `Static method call via instance variable`,
      extendedInformation: `https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#dont-call-static-methods-through-instance-variables`,
      tags: [RuleTag.Styleguide],
      badExample: `METHOD run.
  NEW lcl_helper( )->static_method( ).
ENDMETHOD.`,
      goodExample: `METHOD run.
  lcl_helper=>static_method( ).
ENDMETHOD.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: StaticCallViaInstanceConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile, obj: ABAPObject): Issue[] {
    const issues: Issue[] = [];

    if (this.getConfig().allowInTestclassIncludes === true && file.getFilename().includes(".testclasses.")) {
      return [];
    }

    const staticMethodCalls = new Set<string>();
    for (const [key, method] of methodReferences(new SyntaxLogic(this.reg, obj).run().spaghetti.getTop(), file.getFilename())) {
      if (method.isStatic() === true) {
        staticMethodCalls.add(key);
      }
    }
    if (staticMethodCalls.size === 0) {
      return [];
    }

    const tokens = file.getTokens();
    for (let i = 0; i < tokens.length - 1; i++) {
      const token = tokens[i];
      if (token.getStr() !== "->") {
        continue;
      }

      const next = tokens[i + 1].getStart();
      // a plain reference position also matches a token inside a macro call at the same row and column
      if (staticMethodCalls.has(positionKey(next))
          || (next instanceof VirtualPosition
          && staticMethodCalls.has(positionKey(new Position(next.getRow(), next.getCol()))))) {
        const message = "Avoid calling static method via instance";
        issues.push(Issue.atToken(file, token, message, this.getMetadata().key));
      }
    }

    return issues;
  }

}
