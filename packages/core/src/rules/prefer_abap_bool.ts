import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {EditHelper} from "../edit_helper";
import {ABAPFile} from "../abap/abap_file";
import {ExpressionNode, StatementNode} from "../abap/nodes";
import {Comment} from "../abap/2_statements/statements/_statement";

// only these are replaced by abap_bool in the quick fix
const FIXABLE_TYPES = new Set(["XFELD", "SAP_BOOL", "BOOLE_D", "FLAG"]);

export class PreferAbapBoolConf extends BasicRuleConfig {
  /** Dictionary type names reported, case insensitive, matched against the bare type name only.
   * A quick fix is offered for XFELD, SAP_BOOL, BOOLE_D and FLAG only.
   * @uniqueItems true
   */
  public types?: string[] = ["XFELD", "SAP_BOOL", "BOOLE_D", "FLAG"];
}

export class PreferAbapBool extends ABAPRule {
  private conf = new PreferAbapBoolConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "prefer_abap_bool",
      title: "Prefer abap_bool",
      shortDescription: `Use abap_bool instead of XFELD, SAP_BOOL, BOOLE_D, FLAG for boolean variables`,
      extendedInformation:
        `https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#use-abap_bool-for-booleans

The reported types are configurable via "types", a quick fix is offered for XFELD, SAP_BOOL, BOOLE_D and FLAG only.

Use pseudo comment "#EC PREFER_ABAP_BOOL to accept a single statement.`,
      tags: [RuleTag.Styleguide, RuleTag.SingleFile, RuleTag.Quickfix],
      pseudoComment: "EC PREFER_ABAP_BOOL",
      badExample: `DATA foo TYPE xfeld.`,
      goodExample: `DATA foo TYPE abap_bool.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: PreferAbapBoolConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];
    const structure = file.getStructure();
    if (structure === undefined) {
      return [];
    }

    const statements = [
      ...structure.findAllStatements(Statements.Data),
      ...structure.findAllStatements(Statements.ClassData),
      ...structure.findAllStatements(Statements.Constant),
      ...structure.findAllStatements(Statements.Type),
      ...structure.findAllStatements(Statements.FieldSymbol),
    ];

    const typeNames: {statement: StatementNode, typeName: ExpressionNode | undefined}[] = [];
    for (const stat of statements) {
      typeNames.push({statement: stat, typeName: stat.findFirstExpression(Expressions.TypeName)});
    }

    // parameters of METHODS, CLASS-METHODS, EVENTS, CLASS-EVENTS and FORM
    const parameterStatements = [
      ...structure.findAllStatements(Statements.MethodDef),
      ...structure.findAllStatements(Statements.Events),
      ...structure.findAllStatements(Statements.Form),
    ];
    for (const stat of parameterStatements) {
      const params = [
        ...stat.findAllExpressions(Expressions.TypeParam),
        ...stat.findAllExpressions(Expressions.FormParamType),
      ];
      for (const param of params) {
        typeNames.push({statement: stat, typeName: param.findFirstExpression(Expressions.TypeName)});
      }
    }

    const forbidden = new Set((this.conf.types ?? [...FIXABLE_TYPES]).map(t => t.toUpperCase()));
    const suppressed = this.findSuppressed(file);

    for (const {statement, typeName: typeNameExpr} of typeNames) {
      if (typeNameExpr === undefined) {
        continue;
      }

      const typeName = typeNameExpr.concatTokens().toUpperCase();
      if (forbidden.has(typeName) === false || suppressed.has(statement)) {
        continue;
      }

      const token = typeNameExpr.getFirstToken();
      const fix = FIXABLE_TYPES.has(typeName) ? EditHelper.replaceToken(file, token, "abap_bool") : undefined;
      issues.push(Issue.atToken(
        file, token,
        `Use abap_bool instead of ${typeName}`,
        this.getMetadata().key, this.conf.severity, fix));
    }

    return issues;
  }

  private findSuppressed(file: ABAPFile): Set<StatementNode> {
    const ret = new Set<StatementNode>();
    const statements = file.getStatements();
    const pseudo = this.getMetadata().pseudoComment + "";
    for (let i = 0; i < statements.length - 1; i++) {
      const next = statements[i + 1];
      if (next.get() instanceof Comment && next.concatTokens().toUpperCase().includes(pseudo)) {
        ret.add(statements[i]);
      }
    }
    return ret;
  }
}
