import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {IRuleMetadata, RuleTag} from "./_irule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {ABAPFile} from "../abap/abap_file";
import {ABAPObject} from "../objects/_abap_object";
import {ExpressionNode, StatementNode, TokenNode} from "../abap/nodes";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ISpaghettiScope, ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {CurrentScope} from "../abap/5_syntax/_current_scope";
import {ScopeType} from "../abap/5_syntax/_scope_type";
import {ObjectOriented} from "../abap/5_syntax/_object_oriented";
import {TypeUtils} from "../abap/5_syntax/_type_utils";
import {IdentifierMeta, TypedIdentifier} from "../abap/types/_typed_identifier";
import {IMethodDefinition} from "../abap/types/_method_definition";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {ObjectReferenceType, UnknownType, VoidType} from "../abap/types/basic";
import {OperandTypes} from "./_operand_type";
import {findTypedIdentifier} from "./_type_lookup";
import {constantValue} from "./_literal";

/** an actual parameter, kind is the addition of the call it follows */
interface IActualParameter {
  kind: "EXPORTING" | "IMPORTING" | "CHANGING" | "RECEIVING";
  /** undefined for RECEIVING without a name */
  name: string | undefined;
  token: AbstractToken;
  node: ExpressionNode;
}

export class DynamicCallParameterTypeConf extends BasicRuleConfig {
}

export class DynamicCallParameterType extends ABAPRule {
  private conf = new DynamicCallParameterTypeConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "dynamic_call_parameter_type",
      title: "Dynamic call parameter type",
      shortDescription: `Checks the actual parameters of a dynamic method call whose class and method are named by literals`,
      extendedInformation: `A dynamic method call does not convert its actual parameters: a parameter that is not type compatible
raises CX_SY_DYN_CALL_ILLEGAL_TYPE at runtime, a parameter name the method does not have
CX_SY_DYN_CALL_PARAM_NOT_FOUND. The syntax check cannot see it, so the call fails only when it runs, and
such calls usually sit in a TRY ... CATCH cx_root.

When the class and the method are named by a character literal, a string literal or a constant, and
both are known, the actual parameters are checked as for a static call of the method:
CALL METHOD ('CLASS')=>('METHOD'), CALL METHOD zcl_class=>('METHOD'), CALL METHOD ref->('METHOD'),
CALL METHOD ('METHOD') in the class itself.

Not checked: a name in a variable, a class or method that is not known, PARAMETER-TABLE,
a literal as actual parameter, and an actual parameter whose type is not known.

Does not report any issues if the code contains syntax errors`,
      tags: [RuleTag.Syntax],
      badExample: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING iv_text TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_text TYPE c LENGTH 10.
  CALL METHOD ('LCL')=>('RUN') EXPORTING iv_text = lv_text.`,
      goodExample: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING iv_text TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_text TYPE string.
  CALL METHOD ('LCL')=>('RUN') EXPORTING iv_text = lv_text.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: DynamicCallParameterTypeConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile, obj: ABAPObject): Issue[] {
    const calls = file.getStatements().filter(s => s.get() instanceof Statements.Call
      && s.findDirectExpression(Expressions.MethodSource)?.findDirectExpression(Expressions.Dynamic) !== undefined
      && s.findDirectExpression(Expressions.MethodCallBody)?.findDirectExpression(Expressions.MethodParameters) !== undefined);
    if (calls.length === 0) {
      return [];
    }

    const syntax = new SyntaxLogic(this.reg, obj).run();
    if (syntax.issues.length > 0) {
      return [];
    }

    const types = new OperandTypes(file, syntax.spaghetti);
    const issues: Issue[] = [];
    for (const call of calls) {
      issues.push(...this.checkCall(call, types, syntax.spaghetti, file, obj));
    }
    return issues;
  }

////////////////////////////////////////

  private checkCall(call: StatementNode, types: OperandTypes, spaghetti: ISpaghettiScope,
                    file: ABAPFile, obj: ABAPObject): Issue[] {
    const node = spaghetti.lookupPosition(call.getFirstToken().getStart(), file.getFilename());
    const names = this.findNames(call.findDirectExpression(Expressions.MethodSource)!, node, spaghetti, file);
    if (node === undefined || names === undefined) {
      return [];
    }

    const scope = this.buildScope(node, obj);
    const method = new ObjectOriented(scope).searchMethodName(scope.findObjectDefinition(names.className), names.methodName).method;
    if (method === undefined) {
      return [];
    }

    const typeUtils = new TypeUtils(scope);
    const issues: Issue[] = [];
    for (const actual of this.actualParameters(call)) {
      const message = this.checkParameter(actual, method, types, typeUtils);
      if (message !== undefined) {
        issues.push(Issue.atToken(file, actual.token, message, this.getMetadata().key, this.conf.severity));
      }
    }
    return issues;
  }

  /** the scope for the lookup of methods and the type check, with the classes and interfaces known at the node */
  private buildScope(node: ISpaghettiScopeNode, obj: ABAPObject): CurrentScope {
    const scope = CurrentScope.buildDefault(this.reg, obj);
    const added = new Set<string>();
    // innermost first
    for (const c of node.listClassDefinitions()) {
      const name = c.getName().toUpperCase();
      if (added.has(name) === false) {
        added.add(name);
        scope.addClassDefinition(c);
      }
    }
    for (const i of node.listInterfaceDefinitions()) {
      const name = i.getName().toUpperCase();
      if (added.has(name) === false) {
        added.add(name);
        scope.addInterfaceDefinition(i);
      }
    }
    return scope;
  }

  /** the class and the method of the call, undefined if one of them is not known when the program is compiled */
  private findNames(source: ExpressionNode, node: ISpaghettiScopeNode | undefined, spaghetti: ISpaghettiScope,
                    file: ABAPFile): {className: string, methodName: string} | undefined {
    const children = source.getChildren();
    const first = children[0];
    const last = children[children.length - 1];
    let className: string | undefined = undefined;

    if (children.length === 1) {
      // CALL METHOD (name), a method of the class the call is in
      className = this.enclosingClass(node);
    } else if (children.length === 3) {
      const arrow = children[1].concatTokens();
      if (arrow === "=>" && first.get() instanceof Expressions.Dynamic) {
        className = this.literalName(first, spaghetti, file);
      } else if (arrow === "=>" && first.get() instanceof Expressions.ClassName) {
        className = first.concatTokens();
      } else if (arrow === "->" && first.get() instanceof Expressions.SourceField) {
        const type = node?.findVariable(first.concatTokens())?.getType();
        className = type instanceof ObjectReferenceType ? type.getIdentifierName() : undefined;
      }
    }

    const methodName = last.get() instanceof Expressions.AttributeName
      ? last.concatTokens() : this.literalName(last, spaghetti, file);
    if (className === undefined || methodName === undefined || methodName.toUpperCase() === "CONSTRUCTOR") {
      return undefined;
    }
    return {className, methodName};
  }

  private enclosingClass(node: ISpaghettiScopeNode | undefined): string | undefined {
    while (node !== undefined && node.getIdentifier().stype !== ScopeType.ClassImplementation) {
      node = node.getParent();
    }
    return node?.getIdentifier().sname;
  }

  /** the name in "('NAME')", "(`NAME`)" or "(constant)", undefined for anything else */
  private literalName(dynamic: ExpressionNode | TokenNode, spaghetti: ISpaghettiScope, file: ABAPFile): string | undefined {
    if (!(dynamic instanceof ExpressionNode) || !(dynamic.get() instanceof Expressions.Dynamic)) {
      return undefined;
    }
    const literal = dynamic.findDirectExpression(Expressions.Constant);
    const field = dynamic.findDirectExpression(Expressions.FieldChain);
    let name: string | undefined = undefined;
    if (literal !== undefined) {
      name = constantValue(literal)?.value;
    } else if (field?.getChildren().length === 1) {
      name = this.constantText(findTypedIdentifier(field.getFirstToken().getStart(), spaghetti, file));
    }
    name = name?.trim().toUpperCase();
    // names only, an absolute type name or a name with blanks is left alone
    return name !== undefined && /^[A-Z0-9_/~]+$/.test(name) ? name : undefined;
  }

  private constantText(identifier: TypedIdentifier | undefined): string | undefined {
    const value = identifier?.getValue();
    if (typeof value !== "string" || identifier?.getMeta().includes(IdentifierMeta.ReadOnly) !== true) {
      return undefined;
    }
    return /^(['`])(.*)\1$/.exec(value)?.[2];
  }

  private actualParameters(call: StatementNode): IActualParameter[] {
    const ret: IActualParameter[] = [];
    let kind = "";
    const parameters = call.findDirectExpression(Expressions.MethodCallBody)?.findDirectExpression(Expressions.MethodParameters);
    for (const child of parameters?.getChildren() ?? []) {
      if (child instanceof TokenNode) {
        kind = child.concatTokens().toUpperCase();
        continue;
      } else if (kind !== "EXPORTING" && kind !== "IMPORTING" && kind !== "CHANGING" && kind !== "RECEIVING") {
        // EXCEPTIONS
        continue;
      }
      const list = kind === "RECEIVING" ? [child]
        : [...child.findDirectExpressions(Expressions.ParameterS), ...child.findDirectExpressions(Expressions.ParameterT)];
      for (const parameter of list) {
        const name = parameter.findDirectExpression(Expressions.ParameterName);
        const node = parameter.findDirectExpression(Expressions.Source) ?? parameter.findDirectExpression(Expressions.Target);
        if (node !== undefined) {
          ret.push({kind, name: name?.concatTokens().replace(/^!/, "").toUpperCase(), token: (name ?? node).getFirstToken(), node});
        }
      }
    }
    return ret;
  }

  /** a dynamic call does not convert its actual parameters, so the same rules apply as for a static call */
  private checkParameter(actual: IActualParameter, method: IMethodDefinition, types: OperandTypes,
                         typeUtils: TypeUtils): string | undefined {
    const parameters = method.getParameters();
    const methodName = method.getName().toUpperCase();

    const returning = parameters.getReturning();
    const [formalKind, candidates] = {
      EXPORTING: ["importing", parameters.getImporting()] as const,
      IMPORTING: ["exporting", parameters.getExporting()] as const,
      CHANGING: ["changing", parameters.getChanging()] as const,
      RECEIVING: ["returning", returning ? [returning] : []] as const,
    }[actual.kind];
    const formal = candidates.find(c => actual.name === undefined || c.getName().toUpperCase() === actual.name)?.getType();
    if (formal === undefined) {
      return `Method "${methodName}" has no ${formalKind} parameter "${actual.name ?? ""}", the dynamic call raises an exception`;
    }

    const type = this.actualType(actual.node, types);
    if (type === undefined) {
      return undefined;
    }
    let compatible: boolean;
    if (actual.kind === "EXPORTING") {
      compatible = typeUtils.isAssignableStrict(type, formal, actual.node);
    } else if (actual.kind === "RECEIVING") {
      compatible = typeUtils.isAssignable(formal, type);
    } else {
      compatible = typeUtils.isAssignableStrict(formal, type);
    }
    return compatible ? undefined : `Parameter "${actual.name ?? ""}" of method "${methodName}" is not type compatible, `
      + "the dynamic call raises CX_SY_DYN_CALL_ILLEGAL_TYPE";
  }

  /** undefined for literals and inline declarations, and if it is not known */
  private actualType(node: ExpressionNode, types: OperandTypes): AbstractType | undefined {
    let type: AbstractType | undefined;
    if (node.get() instanceof Expressions.Target) {
      type = types.typeOfChain(node.getChildren());
    } else if (node.getChildren().length === 1 && node.findDirectExpression(Expressions.Constant) !== undefined) {
      return undefined;
    } else {
      type = types.typeOf(node);
      if (type === undefined) {
        // a calculation or a string expression, the number of decimals of a packed result is not known
        const operand = types.operand(node);
        type = operand.packedResult ? undefined : operand.type;
      }
    }
    return type instanceof VoidType || type instanceof UnknownType ? undefined : type;
  }

}
