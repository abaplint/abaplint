import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import * as Structures from "../abap/3_structures/structures";
import {ExpressionNode, StatementNode, StructureNode} from "../abap/nodes";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {IdentifierMeta} from "../abap/types/_typed_identifier";
import {Issue} from "../issue";
import {IRegistry} from "../_iregistry";
import {ABAPObject} from "../objects/_abap_object";
import {IObject} from "../objects/_iobject";
import {DataDefinition} from "../objects";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {structurePath} from "./_structure_path";

export class DynamicNameExistsConf extends BasicRuleConfig {
  /** Skip a statement guarded against the name not existing: describe_by_name with EXCEPTIONS,
   *  CREATE OBJECT, CREATE DATA or CALL METHOD inside TRY with a CATCH of the corresponding exception */
  public allowGuarded: boolean = true;
}

// the RTTI classes, describe_by_name is a static method of cl_abap_typedescr
const RTTI_CLASSES = new Set(["CL_ABAP_TYPEDESCR", "CL_ABAP_DATADESCR", "CL_ABAP_ELEMDESCR",
  "CL_ABAP_COMPLEXDESCR", "CL_ABAP_STRUCTDESCR", "CL_ABAP_TABLEDESCR", "CL_ABAP_REFDESCR",
  "CL_ABAP_OBJECTDESCR", "CL_ABAP_CLASSDESCR", "CL_ABAP_INTFDESCR"]);

// a CATCH of one of these in a surrounding TRY handles a dynamic name that does not exist
const GUARD_EXCEPTIONS = new Set(["CX_ROOT", "CX_DYNAMIC_CHECK", "CX_SY_CREATE_ERROR",
  "CX_SY_CREATE_OBJECT_ERROR", "CX_SY_CREATE_DATA_ERROR", "CX_SY_DYN_CALL_ERROR",
  "CX_SY_DYN_CALL_ILLEGAL_CLASS"]);

interface ICandidate {
  /** the literal, or the constant used in the dynamic position */
  node: ExpressionNode;
  /** true: class or interface, false: any global type */
  classOnly: boolean;
  guarded: boolean;
}

export class DynamicNameExists implements IRule {
  private reg: IRegistry;
  private conf = new DynamicNameExistsConf();
  private typeNames: Set<string> | undefined = undefined;

  public getMetadata(): IRuleMetadata {
    return {
      key: "dynamic_name_exists",
      title: "Dynamic name exists",
      shortDescription: `Reports a literal class, interface or type name in a dynamic position which does not exist`,
      extendedInformation: `A name given as a literal in a dynamic position is not checked by the syntax check, a name
which does not exist compiles but fails at runtime, eg. after a rename which missed the literal.

Checked positions:

* CREATE OBJECT ... TYPE (name), the name of a class or interface
* CALL METHOD (name)=>meth, the name of a class or interface
* CREATE DATA ... TYPE (name) and TYPE REF TO (name), the name of a type
* describe_by_name( name ) of the RTTI classes cl_abap_typedescr, cl_abap_structdescr etc., the name of a type

The name is a text literal, a string literal, or a constant whose value is one. An absolute name \\CLASS=name,
\\INTERFACE=name or \\TYPE=name is read as name.

Reported is a name inside the errorNamespace which is neither an object of the files or dependencies (any object
type for type names, CLAS or INTF otherwise, including the SQL view and entity names of CDS views), nor a local
class, interface or type visible at the statement.

Not reported:

* names outside the errorNamespace
* a variable operand, a string template, a concatenation, a text symbol
* names with a component or a path, eg. zcl_foo=>ty_bar, zstruc-field or \\PROGRAM=zfoo\\CLASS=lcl_bar
* with option allowGuarded: describe_by_name with an EXCEPTIONS addition, and a statement inside TRY with a CATCH of
  cx_root, cx_dynamic_check, cx_sy_create_error, cx_sy_create_object_error, cx_sy_create_data_error,
  cx_sy_dyn_call_error or cx_sy_dyn_call_illegal_class`,
      tags: [RuleTag.Syntax],
      badExample: `CREATE OBJECT lo_object TYPE ('ZCL_DOES_NOT_EXIST').`,
      goodExample: `CREATE OBJECT lo_object TYPE ('ZCL_EXISTS').`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: DynamicNameExistsConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    this.typeNames = undefined;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject)) {
      return [];
    }

    const output: Issue[] = [];
    let spaghetti: ISpaghettiScope | undefined = undefined;

    for (const file of obj.getABAPFiles()) {
      const structure = file.getStructure();
      for (const statement of file.getStatements()) {
        for (const candidate of this.findCandidates(statement, structure)) {
          if (candidate.guarded === true && this.conf.allowGuarded === true) {
            continue;
          }

          let name = this.literalValue(candidate.node);
          const isConstant = name === undefined;
          if (isConstant && candidate.node.get() instanceof Expressions.FieldChain === false) {
            continue;
          }

          if (isConstant || this.mightBeMissing(name!, candidate.classOnly)) {
            if (spaghetti === undefined) {
              spaghetti = new SyntaxLogic(this.reg, obj).run().spaghetti;
            }
            const start = candidate.node.getFirstToken().getStart();
            const scope = spaghetti.lookupPosition(start, file.getFilename());
            if (scope === undefined) {
              continue;
            }

            if (isConstant) {
              const variable = scope.findVariable(candidate.node.concatTokens());
              const value = variable?.getValue();
              if (variable === undefined
                  || variable.getMeta().includes(IdentifierMeta.ReadOnly) === false
                  || variable.getMeta().includes(IdentifierMeta.Static) === false
                  || typeof value !== "string") {
                continue;
              }
              name = this.unquote(value);
              if (name === undefined || this.mightBeMissing(name, candidate.classOnly) === false) {
                continue;
              }
            }

            if (scope.findClassDefinition(name!) !== undefined
                || scope.findInterfaceDefinition(name!) !== undefined
                || (candidate.classOnly === false && scope.findType(name!) !== undefined)) {
              continue;
            }

            const message = "Dynamic name \"" + name + "\" not found";
            output.push(Issue.atToken(file, candidate.node.getFirstToken(), message, this.getMetadata().key, this.conf.severity));
          }
        }
      }
    }

    return output;
  }

  private findCandidates(statement: StatementNode, structure: StructureNode | undefined): ICandidate[] {
    const ret: ICandidate[] = [];
    const get = statement.get();

    let guarded: boolean | undefined = undefined;
    const isGuarded = () => {
      if (guarded === undefined) {
        guarded = this.insideGuardingTry(statement, structure);
      }
      return guarded;
    };

    if (get instanceof Statements.CreateObject || get instanceof Statements.CreateData) {
      const operand = this.dynamicOperand(statement.findDirectExpression(Expressions.Dynamic));
      if (operand !== undefined && this.afterTypeKeyword(statement, operand)) {
        ret.push({node: operand, classOnly: get instanceof Statements.CreateObject, guarded: isGuarded()});
      }
    } else if (get instanceof Statements.Call) {
      const source = statement.findDirectExpression(Expressions.MethodSource);
      const children = source?.getChildren() || [];
      if (children.length >= 2
          && children[0].get() instanceof Expressions.Dynamic
          && children[1].concatTokens() === "=>") {
        const operand = this.dynamicOperand(children[0] as ExpressionNode);
        if (operand !== undefined) {
          ret.push({node: operand, classOnly: true, guarded: isGuarded()});
        }
      } else if (children.length === 3
          && children[0].get() instanceof Expressions.ClassName
          && children[1].concatTokens() === "=>"
          && this.isDescribeByName(children[0].concatTokens(), children[2].concatTokens())) {
        const body = statement.findDirectExpression(Expressions.MethodCallBody);
        const operand = this.describeOperand(body);
        if (operand !== undefined) {
          ret.push({node: operand, classOnly: false, guarded: this.hasExceptions(body)});
        }
      }
    }

    for (const chain of statement.findAllExpressionsRecursive(Expressions.MethodCallChain)) {
      const children = chain.getChildren();
      if (children.length >= 3
          && children[0].get() instanceof Expressions.ClassName
          && children[1].concatTokens() === "=>"
          && children[2] instanceof ExpressionNode
          && children[2].get() instanceof Expressions.MethodCall) {
        const methodName = children[2].findDirectExpression(Expressions.MethodName)?.concatTokens() || "";
        if (this.isDescribeByName(children[0].concatTokens(), methodName)) {
          const param = children[2].findDirectExpression(Expressions.MethodCallParam);
          const operand = this.describeOperand(param);
          if (operand !== undefined) {
            ret.push({node: operand, classOnly: false, guarded: this.hasExceptions(param)});
          }
        }
      }
    }

    return ret;
  }

  /** only the dynamic type, not a dynamic key or LIKE (name) */
  private afterTypeKeyword(statement: StatementNode, operand: ExpressionNode): boolean {
    const children = statement.getChildren();
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child instanceof ExpressionNode && child.get() instanceof Expressions.Dynamic && child.getChildren().includes(operand)) {
        const before = children[i - 1]?.concatTokens().toUpperCase();
        const twoBefore = children[i - 2]?.concatTokens().toUpperCase();
        return before === "TYPE" || (before === "TO" && twoBefore === "REF" && children[i - 3]?.concatTokens().toUpperCase() === "TYPE");
      }
    }
    return false;
  }

  private isDescribeByName(className: string, methodName: string): boolean {
    return RTTI_CLASSES.has(className.toUpperCase()) && methodName.toUpperCase() === "DESCRIBE_BY_NAME";
  }

  /** the literal or the single field in (...) */
  private dynamicOperand(dynamic: ExpressionNode | undefined): ExpressionNode | undefined {
    const operand = dynamic?.getChildren()[1];
    if (operand instanceof ExpressionNode
        && (operand.get() instanceof Expressions.Constant || this.isSimpleField(operand))) {
      return operand;
    }
    return undefined;
  }

  /** the P_NAME parameter, positional or named */
  private describeOperand(param: ExpressionNode | undefined): ExpressionNode | undefined {
    if (param === undefined) {
      return undefined;
    }

    let source = param.findDirectExpression(Expressions.Source);
    if (source === undefined) {
      for (const p of param.findAllExpressions(Expressions.ParameterS)) {
        if (p.findDirectExpression(Expressions.ParameterName)?.concatTokens().toUpperCase() === "P_NAME") {
          source = p.findDirectExpression(Expressions.Source);
        }
      }
    }

    const children = source?.getChildren() || [];
    if (children.length !== 1 || !(children[0] instanceof ExpressionNode)) {
      return undefined;
    }
    const operand = children[0];
    if (operand.get() instanceof Expressions.Constant || this.isSimpleField(operand)) {
      return operand;
    }
    return undefined;
  }

  private isSimpleField(node: ExpressionNode): boolean {
    if (!(node.get() instanceof Expressions.FieldChain) || node.getChildren().length !== 1) {
      return false;
    }
    const sourceField = node.getChildren()[0];
    return sourceField instanceof ExpressionNode && sourceField.get() instanceof Expressions.SourceField;
  }

  private hasExceptions(node: ExpressionNode | undefined): boolean {
    return node?.findFirstExpression(Expressions.ParameterListExceptions) !== undefined;
  }

  private insideGuardingTry(statement: StatementNode, structure: StructureNode | undefined): boolean {
    if (structure === undefined) {
      return false;
    }
    const path = structurePath(structure, statement) || [];
    for (let i = 0; i < path.length - 1; i++) {
      const tryNode = path[i];
      if (!(tryNode.get() instanceof Structures.Try) || !(path[i + 1].get() instanceof Structures.Body)) {
        continue;
      }
      for (const c of tryNode.findDirectStructures(Structures.Catch)) {
        const catchStatement = c.findDirectStatement(Statements.Catch);
        for (const className of catchStatement?.findDirectExpressions(Expressions.ClassName) || []) {
          if (GUARD_EXCEPTIONS.has(className.concatTokens().toUpperCase())) {
            return true;
          }
        }
      }
    }
    return false;
  }

  /** the name of a single text or string literal, undefined for anything else */
  private literalValue(node: ExpressionNode): string | undefined {
    if (!(node.get() instanceof Expressions.Constant)) {
      return undefined;
    }
    const children = node.getChildren();
    if (children.length !== 1 || !(children[0].get() instanceof Expressions.ConstantString)) {
      return "";
    }
    return this.unquote(children[0].concatTokens()) ?? "";
  }

  private unquote(literal: string): string | undefined {
    const first = literal.substring(0, 1);
    if (literal.length < 2 || (first !== "'" && first !== "`") || literal.substring(literal.length - 1) !== first) {
      return undefined;
    }
    let name = literal.substring(1, literal.length - 1).trim().toUpperCase();
    const absolute = name.match(/^\\(CLASS|INTERFACE|TYPE)=([^\\]+)$/);
    if (absolute) {
      name = absolute[2];
    }
    return name;
  }

  /** false if the name exists globally or is not a plain name in the error namespace */
  private mightBeMissing(name: string, classOnly: boolean): boolean {
    if (name === ""
        || /^[A-Z0-9_/]+$/.test(name) === false
        || this.reg.inErrorNamespace(name) === false) {
      return false;
    }
    if (classOnly) {
      return this.reg.getObject("CLAS", name) === undefined
        && this.reg.getObject("INTF", name) === undefined;
    }
    const names = this.getTypeNames();
    if (names.has(name)) {
      return false;
    }
    for (const pool of this.reg.getObjectsByType("TYPE")) {
      if (name.startsWith(pool.getName().toUpperCase() + "_")) {
        return false;
      }
    }
    return true;
  }

  private getTypeNames(): Set<string> {
    if (this.typeNames === undefined) {
      this.typeNames = new Set<string>();
      for (const o of this.reg.getObjects()) {
        this.typeNames.add(o.getName().toUpperCase());
        if (o instanceof DataDefinition) {
          const sqlView = o.getSQLViewName();
          if (sqlView) {
            this.typeNames.add(sqlView.toUpperCase());
          }
          const definition = o.getDefinitionName();
          if (definition) {
            this.typeNames.add(definition.toUpperCase());
          }
        }
      }
    }
    return this.typeNames;
  }

}
