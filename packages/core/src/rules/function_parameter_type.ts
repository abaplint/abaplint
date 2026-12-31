import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {ABAPObject} from "../objects/_abap_object";
import {IRegistry} from "../_iregistry";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {CurrentScope} from "../abap/5_syntax/_current_scope";
import {TypeUtils} from "../abap/5_syntax/_type_utils";
import {FunctionModuleDefinition, FunctionModuleParameterDirection} from "../abap/types";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {ExpressionNode} from "../abap/nodes";
import {nodeChainType, operandChain} from "./_type_lookup";
import {FunctionModuleIndex} from "./_function_modules";

export class FunctionParameterTypeConf extends BasicRuleConfig {
}

export class FunctionParameterType extends ABAPRule {
  private conf = new FunctionParameterTypeConf();
  private functionModules: FunctionModuleIndex;

  public getMetadata(): IRuleMetadata {
    return {
      key: "function_parameter_type",
      title: "Function module parameter type",
      shortDescription: `Actual parameters of CALL FUNCTION that are not compatible with a typed parameter of the function module`,
      extendedInformation: `CALL FUNCTION is not checked by the syntax check: an actual parameter whose type does not match
the typed formal parameter activates, and the call fails at runtime with CALL_FUNCTION_CONFLICT_TYPE
(CX_SY_DYN_CALL_ILLEGAL_TYPE), eg. a string passed to a CHAR 30 parameter, or a field of the wrong length.

Checked: CALL FUNCTION with a literal name of a function module that is in the registry, the EXPORTING,
IMPORTING and CHANGING parameters, when the formal parameter is typed with a data element, structure or
table type of the registry, a field of such a table, or a built-in type with all its attributes, and the
actual parameter is a variable, field symbol, attribute or component of these.

Not reported: a function module name in a variable, a function module that is not in the registry,
DESTINATION, IN UPDATE TASK, IN BACKGROUND TASK/UNIT and STARTING NEW TASK, TABLES parameters,
generic formal parameters (untyped, ANY, c, n, x and p without length), formal parameters typed with a
void or unknown type, a type of the function group's TOP include, a type pool or a class,
reference actual parameters, and actual parameters that are literals, calculations, calls,
offset/length accesses or inline declarations.

Does not report any issues if the code contains syntax errors`,
      tags: [RuleTag.Syntax],
      badExample: `" Z_SET: IMPORTING iv_name TYPE char30
DATA lv_name TYPE string.
CALL FUNCTION 'Z_SET'
  EXPORTING
    iv_name = lv_name.`,
      goodExample: `" Z_SET: IMPORTING iv_name TYPE char30
DATA lv_name TYPE char30.
CALL FUNCTION 'Z_SET'
  EXPORTING
    iv_name = lv_name.`,
    };
  }

  public initialize(reg: IRegistry) {
    super.initialize(reg);
    this.functionModules = new FunctionModuleIndex(reg);
    return this;
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: FunctionParameterTypeConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile, obj: ABAPObject): Issue[] {
    if (obj.getType() === "INTF" || file.getStructure() === undefined) {
      return [];
    }

    const calls = file.getStatements().filter(s => s.get() instanceof Statements.CallFunction);
    if (calls.length === 0) {
      return [];
    }

    const syntax = new SyntaxLogic(this.reg, obj).run();
    if (syntax.issues.length > 0) {
      return [];
    }

    // the scope is only used by the type check for object references, which are not checked
    const typeUtils = new TypeUtils(CurrentScope.buildDefault(this.reg, obj));
    const issues: Issue[] = [];
    for (const call of calls) {
      const module = this.functionModules.findLocalCall(call);
      const parameters = call.findDirectExpression(Expressions.FunctionParameters);
      if (module === undefined || parameters === undefined) {
        continue;
      }
      issues.push(...this.checkParameters(parameters, module, typeUtils, syntax.spaghetti, file));
    }
    return issues;
  }

  private checkParameters(node: ExpressionNode, module: FunctionModuleDefinition, typeUtils: TypeUtils,
                          spaghetti: ISpaghettiScope, file: ABAPFile): Issue[] {
    const issues: Issue[] = [];

    // EXPORTING passes the actual parameter to an IMPORTING parameter of the function module
    for (const param of node.findAllExpressions(Expressions.FunctionExportingParameter)) {
      const source = param.findDirectExpression(Expressions.Source) || param.findDirectExpression(Expressions.SimpleSource3);
      const formal = this.functionModules.formalType(param, FunctionModuleParameterDirection.importing, module)?.type;
      const actual = this.actualType(source, spaghetti, file);
      if (source && formal && actual && typeUtils.isAssignableStrict(actual, formal, source) === false) {
        issues.push(this.issue(param, source, file));
      }
    }

    // IMPORTING receives an EXPORTING parameter of the function module, CHANGING a CHANGING one, TABLES is not checked
    const importingList = node.findExpressionAfterToken("IMPORTING");
    const changingList = node.findExpressionAfterToken("CHANGING");
    for (const paramList of [importingList, changingList]) {
      if (paramList === undefined) {
        continue;
      }
      const direction = paramList === importingList
        ? FunctionModuleParameterDirection.exporting
        : FunctionModuleParameterDirection.changing;
      for (const param of paramList.findDirectExpressions(Expressions.ParameterT)) {
        const target = param.findDirectExpression(Expressions.Target);
        const formal = this.functionModules.formalType(param, direction, module)?.type;
        const actual = this.actualType(target, spaghetti, file);
        if (target && formal && actual && typeUtils.isAssignableStrict(formal, actual) === false) {
          issues.push(this.issue(param, target, file));
        }
      }
    }

    return issues;
  }

  /** the type of an actual parameter that is a variable, field symbol, attribute or component of these.
   *  A reference is not checked: the function module definition does not tell TYPE REF TO apart from TYPE */
  private actualType(node: ExpressionNode | undefined, spaghetti: ISpaghettiScope, file: ABAPFile): AbstractType | undefined {
    const chain = node ? operandChain(node) : undefined;
    const type = chain ? nodeChainType(chain, spaghetti, file) : undefined;
    if (type === undefined || TypeUtils.isReference(type)) {
      return undefined;
    }
    return type;
  }

  private issue(param: ExpressionNode, actual: ExpressionNode, file: ABAPFile): Issue {
    const name = param.findDirectExpression(Expressions.ParameterName)?.concatTokens().toUpperCase();
    const message = "Function module parameter type not compatible, " + name;
    return Issue.atToken(file, actual.getFirstToken(), message, this.getMetadata().key, this.conf.severity);
  }

}
