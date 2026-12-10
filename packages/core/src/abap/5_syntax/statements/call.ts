import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {MethodCallChain} from "../expressions/method_call_chain";
import {MethodSource} from "../expressions/method_source";
import {MethodCallBody} from "../expressions/method_call_body";
import {ISuppliedParameter} from "../expressions/method_parameters";
import {VoidType} from "../../types/basic/void_type";
import {ObjectReferenceType} from "../../types/basic";
import {IdentifierMeta} from "../../types/_typed_identifier";
import {IMethodDefinition} from "../../types/_method_definition";
import {AbstractType} from "../../types/basic/_abstract_type";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {ObjectOriented} from "../_object_oriented";
import {TypeUtils} from "../_type_utils";

export class Call implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const children = node.getChildren();

    if (children.length === 2) {
      const first = children[0] as ExpressionNode;
      MethodCallChain.runSyntax(first, input);
      return;
    }

    const methodSource = children[2] as ExpressionNode;
    if (methodSource === undefined) {
      const message = "Call, child MethodSource not found";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }
    const methodDef = MethodSource.runSyntax(methodSource, input);

    const body = children[3];
    if (body instanceof ExpressionNode) {
      // todo, resolve the method definition above and pass, if possible, in case of dynamic pass void
      const dynamic = methodDef instanceof VoidType && methodDef.getVoided() === "Dynamic"
        ? Call.findLiteralMethod(methodSource, input) : undefined;
      const supplied: ISuppliedParameter[] | undefined = dynamic === undefined ? undefined : [];
      MethodCallBody.runSyntax(body, input, methodDef || VoidType.get("CallTODO"), supplied);
      if (dynamic !== undefined && supplied !== undefined) {
        Call.checkDynamicParameters(dynamic, supplied, input);
      }
    }

  }

  /** the method of a dynamic call whose class and method are named by literals or constants,
   * undefined if a name is not known when the program is compiled or the method is not found */
  private static findLiteralMethod(methodSource: ExpressionNode, input: SyntaxInput): IMethodDefinition | undefined {
    const children = methodSource.getChildren();
    let className: string | undefined;
    let methodNode: ExpressionNode | undefined;

    if (children.length === 1 && children[0].get() instanceof Expressions.Dynamic) {
      // CALL METHOD (name), a method of the class the call is in
      className = input.scope.getEnclosingClassName();
      methodNode = children[0] as ExpressionNode;
    } else if (children.length === 3) {
      const [first, arrow, last] = children;
      if (!(last instanceof ExpressionNode) || !(first instanceof ExpressionNode)) {
        return undefined;
      }
      methodNode = last;
      const arrowStr = arrow.getFirstToken().getStr();
      if (arrowStr === "=>" && first.get() instanceof Expressions.Dynamic) {
        className = Call.literalName(first, input);
      } else if (arrowStr === "=>" && first.get() instanceof Expressions.ClassName) {
        className = first.getFirstToken().getStr();
      } else if (arrowStr === "->" && first.get() instanceof Expressions.SourceField) {
        const type = input.scope.findVariable(first.getFirstToken().getStr())?.getType();
        className = type instanceof ObjectReferenceType ? type.getIdentifierName() : undefined;
      }
    }

    if (className === undefined || methodNode === undefined) {
      return undefined;
    }
    let methodName: string | undefined;
    if (methodNode.get() instanceof Expressions.Dynamic) {
      methodName = Call.literalName(methodNode, input);
    } else if (methodNode.get() instanceof Expressions.AttributeName) {
      methodName = methodNode.getFirstToken().getStr();
    }
    if (methodName === undefined || methodName.toUpperCase() === "CONSTRUCTOR") {
      return undefined;
    }

    const def = input.scope.findObjectDefinition(className);
    if (def === undefined) {
      return undefined;
    }
    return new ObjectOriented(input.scope).searchMethodName(def, methodName).method;
  }

  /** the name in a dynamic position, "('NAME')", "(`NAME`)" or "(constant)", undefined for anything else */
  private static literalName(dynamic: ExpressionNode, input: SyntaxInput): string | undefined {
    let text: string | undefined;
    const constant = dynamic.findDirectExpression(Expressions.Constant);
    const field = dynamic.findDirectExpression(Expressions.FieldChain);
    if (constant !== undefined && constant.getChildren().length === 1
        && constant.findDirectExpression(Expressions.ConstantString) !== undefined) {
      text = constant.getFirstToken().getStr();
    } else if (field !== undefined && field.getChildren().length === 1) {
      const identifier = input.scope.findVariable(field.getFirstToken().getStr());
      const value = identifier?.getValue();
      if (identifier?.getMeta().includes(IdentifierMeta.ReadOnly) && typeof value === "string") {
        text = value;
      }
    }

    if (text === undefined || text.length < 2) {
      return undefined;
    }
    const quote = text.charAt(0);
    if ((quote !== "'" && quote !== "`") || text.charAt(text.length - 1) !== quote) {
      return undefined;
    }
    const name = text.substring(1, text.length - 1).trim().toUpperCase();
    // names only, an absolute type name or a name with blanks is left alone
    return /^[A-Z0-9_/~]+$/.test(name) ? name : undefined;
  }

  /** a dynamic call does not convert its actual parameters, a parameter of the wrong type or name
   * raises an exception at runtime, so the same rules apply as for a static call */
  private static checkDynamicParameters(method: IMethodDefinition, supplied: readonly ISuppliedParameter[], input: SyntaxInput) {
    const typeUtils = new TypeUtils(input.scope);
    const parameters = method.getParameters();
    const methodName = method.getName().toUpperCase();

    for (const s of supplied) {
      let formal: AbstractType | undefined;
      let formalKind: string;
      if (s.kind === "EXPORTING") {
        formalKind = "importing";
        formal = parameters.getImporting().find(p => p.getName().toUpperCase() === s.name)?.getType();
      } else if (s.kind === "IMPORTING") {
        formalKind = "exporting";
        formal = parameters.getExporting().find(p => p.getName().toUpperCase() === s.name)?.getType();
      } else if (s.kind === "CHANGING") {
        formalKind = "changing";
        formal = parameters.getChanging().find(p => p.getName().toUpperCase() === s.name)?.getType();
      } else {
        formalKind = "returning";
        const returning = parameters.getReturning();
        formal = s.name === undefined || returning?.getName().toUpperCase() === s.name ? returning?.getType() : undefined;
      }

      if (formal === undefined) {
        const message = `Method "${methodName}" has no ${formalKind} parameter "${s.name ?? ""}", the dynamic call raises an exception`;
        input.scope.addDynamicCallParameter(message, s.token);
        continue;
      } else if (s.type === undefined || s.type instanceof VoidType) {
        continue;
      } else if (s.kind === "EXPORTING" && Call.isLiteral(s.node)) {
        continue;
      }

      let compatible: boolean;
      if (s.kind === "EXPORTING") {
        compatible = typeUtils.isAssignableStrict(s.type, formal, s.node);
      } else if (s.kind === "RECEIVING") {
        compatible = typeUtils.isAssignable(formal, s.type);
      } else {
        compatible = typeUtils.isAssignableStrict(formal, s.type);
      }
      if (compatible === false) {
        const message = `Parameter "${s.name ?? ""}" of method "${methodName}" is not type compatible, `
          + "the dynamic call raises CX_SY_DYN_CALL_ILLEGAL_TYPE";
        input.scope.addDynamicCallParameter(message, s.token);
      }
    }
  }

  private static isLiteral(source: ExpressionNode): boolean {
    return source.getChildren().length === 1 && source.findDirectExpression(Expressions.Constant) !== undefined;
  }
}
