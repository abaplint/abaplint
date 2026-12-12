import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {ABAPObject} from "../objects/_abap_object";
import {IRegistry} from "../_iregistry";
import {FunctionGroup} from "../objects";
import {DDIC} from "../ddic";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {CurrentScope} from "../abap/5_syntax/_current_scope";
import {TypeUtils} from "../abap/5_syntax/_type_utils";
import {FunctionModuleDefinition, FunctionModuleParameterDirection} from "../abap/types";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {StructureType, UnknownType, VoidType} from "../abap/types/basic";
import {ExpressionNode, StatementNode} from "../abap/nodes";
import {nodeChainType, operandChain} from "./_type_lookup";

export class FunctionParameterTypeConf extends BasicRuleConfig {
}

export class FunctionParameterType extends ABAPRule {
  private conf = new FunctionParameterTypeConf();
  private functionModules: Map<string, FunctionModuleDefinition> | undefined;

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
    this.functionModules = undefined;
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
      const module = this.findLocalCall(call);
      const parameters = call.findDirectExpression(Expressions.FunctionParameters);
      if (module === undefined || parameters === undefined) {
        continue;
      }
      issues.push(...this.checkParameters(parameters, module, typeUtils, syntax.spaghetti, file));
    }
    return issues;
  }

  /** the function module of a plain call by a literal name, if it is in the registry. A call by a variable is not
   *  checked, nor an RFC, update or background call, which pass the parameters differently */
  private findLocalCall(node: StatementNode): FunctionModuleDefinition | undefined {
    const name = node.findDirectExpression(Expressions.FunctionName);
    if (name === undefined
        || name.findFirstExpression(Expressions.FieldChain) !== undefined
        || node.findDirectExpression(Expressions.Destination) !== undefined
        || node.findDirectTokenByText("IN") !== undefined
        || node.findDirectTokenByText("STARTING") !== undefined) {
      return undefined;
    }
    return this.findFunctionModule(name.concatTokens().replace(/'/g, "").replace(/`/g, ""));
  }

  private checkParameters(node: ExpressionNode, module: FunctionModuleDefinition, typeUtils: TypeUtils,
                          spaghetti: ISpaghettiScope, file: ABAPFile): Issue[] {
    const issues: Issue[] = [];

    // EXPORTING passes the actual parameter to an IMPORTING parameter of the function module
    for (const param of node.findAllExpressions(Expressions.FunctionExportingParameter)) {
      const source = param.findDirectExpression(Expressions.Source) || param.findDirectExpression(Expressions.SimpleSource3);
      const formal = this.formalType(param, FunctionModuleParameterDirection.importing, module);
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
        const formal = this.formalType(param, direction, module);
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

  /** the type of a formal parameter of the function module, if it is typed with a data element,
   *  structure, table type or table field of the registry, or with a complete built-in type.
   *  Anything else is not checked: a generic typing, a type from the function group, a type pool,
   *  a class or a void object */
  private formalType(param: ExpressionNode, direction: FunctionModuleParameterDirection,
                     module: FunctionModuleDefinition): AbstractType | undefined {
    const name = param.findDirectExpression(Expressions.ParameterName)?.concatTokens().toUpperCase();
    const typeName = module.getParameters().find(p => p.direction === direction && p.name.toUpperCase() === name)?.type?.toUpperCase();
    if (typeName === undefined) {
      return undefined;
    }

    const ddic = new DDIC(this.reg);
    let found = ddic.lookupNoVoid(typeName)?.type;
    if (found === undefined && typeName.includes("-")) {
      const [table, field] = typeName.split("-");
      const structure = ddic.lookupNoVoid(table)?.type;
      if (structure instanceof StructureType) {
        found = structure.getComponentByName(field);
      }
    } else if (found === undefined && ["C", "N", "X", "P"].includes(typeName) === false) {
      // c, n, x and p without a length are generic in a function module signature
      found = ddic.lookupBuiltinType(typeName);
    }

    if (found === undefined || found.isGeneric() || found.containsVoid()
        || found instanceof UnknownType || found instanceof VoidType) {
      return undefined;
    }
    return found;
  }

  private issue(param: ExpressionNode, actual: ExpressionNode, file: ABAPFile): Issue {
    const name = param.findDirectExpression(Expressions.ParameterName)?.concatTokens().toUpperCase();
    const message = "Function module parameter type not compatible, " + name;
    return Issue.atToken(file, actual.getFirstToken(), message, this.getMetadata().key, this.conf.severity);
  }

  private findFunctionModule(name: string): FunctionModuleDefinition | undefined {
    if (this.functionModules === undefined) {
      this.functionModules = new Map<string, FunctionModuleDefinition>();
      for (const fugr of this.reg.getObjectsByType("FUGR")) {
        for (const module of (fugr as FunctionGroup).getModules()) {
          this.functionModules.set(module.getName().toUpperCase(), module);
        }
      }
    }
    return this.functionModules.get(name.toUpperCase());
  }

}
