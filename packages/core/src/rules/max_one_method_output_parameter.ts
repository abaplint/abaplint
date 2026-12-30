import {Issue} from "../issue";
import {ABAPFile} from "../abap/abap_file";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";

export class MaxOneMethodOutputParameterConf extends BasicRuleConfig {
}

export class MaxOneMethodOutputParameter extends ABAPRule {
  private conf = new MaxOneMethodOutputParameterConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "max_one_method_output_parameter",
      title: "Maximum one method output parameter",
      shortDescription: "Report methods declaring more than one EXPORTING, CHANGING or RETURNING parameter.",
      extendedInformation: "https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#return-export-or-change-exactly-one-parameter",
      tags: [RuleTag.Styleguide, RuleTag.SingleFile],
      badExample: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS compute EXPORTING a TYPE i b TYPE i.
ENDCLASS.`,
      goodExample: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS compute RETURNING VALUE(result) TYPE i.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: MaxOneMethodOutputParameterConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const ret: Issue[] = [];
    const structure = file.getStructure();
    if (structure === undefined) {
      return ret;
    }

    for (const def of structure.findAllStatements(Statements.MethodDef)) {
      const sections = [Expressions.MethodDefExporting, Expressions.MethodDefChanging, Expressions.MethodDefReturning];
      const count = sections.reduce((sum, section) => sum
        + (def.findFirstExpression(section)?.findAllExpressions(Expressions.MethodParamName).length ?? 0), 0);
      if (count > 1) {
        const token = def.findFirstExpression(Expressions.MethodName)?.getFirstToken() ?? def.getFirstToken();
        ret.push(Issue.atToken(file, token, `Prefer at most one output parameter, found ${count}`,
                               this.getMetadata().key, this.conf.severity));
      }
    }
    return ret;
  }
}
