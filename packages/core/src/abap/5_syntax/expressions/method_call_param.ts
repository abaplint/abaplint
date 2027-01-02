import {ExpressionNode} from "../../nodes";
import {DataType, TableType, VoidType} from "../../types/basic";
import * as Expressions from "../../2_statements/expressions";
import {IMethodDefinition} from "../../types/_method_definition";
import {MethodParameters} from "./method_parameters";
import {AbstractToken} from "../../1_lexer/tokens/abstract_token";
import {WParenRight, WParenRightW} from "../../1_lexer/tokens";
import {Source} from "./source";
import {AbstractType} from "../../types/basic/_abstract_type";
import {TypeUtils} from "../_type_utils";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {Constant} from "./constant";
import {checkOffsetLength} from "./_check_offset_length";
import {checkTextSymbol} from "./_check_text_symbol";
import {checkHeaderLine} from "./_check_header_line";
import {isSourceCompatible} from "../_substring_parameter";
import {checkStringExpression} from "./_check_string_expression";
import {BuiltIn, BuiltInMethod} from "../_builtin";
import {TypedIdentifier} from "../../types/_typed_identifier";

export class MethodCallParam {
  /** returns the type of the unnamed argument, if any, the types of "name = value" arguments are added to namedTypes */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, method: IMethodDefinition | VoidType,
                          namedTypes?: Map<string, AbstractType>): AbstractType | undefined {
    if (!(node.get() instanceof Expressions.MethodCallParam)) {
      const message = "MethodCallParam, unexpected input";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    const children = node.getChildren();
    if (children.length < 2 || children.length > 3) {
      const message = "MethodCallParam, unexpected child length";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    const child = children[1];

    if (child.get() instanceof WParenRight || child.get() instanceof WParenRightW) {
      if (!(method instanceof VoidType)) {
        const required = method.getParameters().getRequiredParameters();
        if (required.length > 0) {
          const message = "Parameter \"" + required[0].getName() + "\" must be supplied";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
      }
    } else if (child instanceof ExpressionNode
        && (child.get() instanceof Expressions.Source
        || child.get() instanceof Expressions.ConstantString)) {
      return this.runUnnamed(child, node.getFirstToken(), input, method);
    } else if (this.takesOnlyUnnamedArgument(method)) {
      const message = `Built-in function "${method.getName().toLowerCase()}" takes its argument without a parameter name`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    } else if (child instanceof ExpressionNode && child.get() instanceof Expressions.ParameterListS) {
      new MethodParameters().checkExporting(child, input, method, true, namedTypes);
    } else if (child.get() instanceof Expressions.MethodParameters) {
      new MethodParameters().runSyntax(child, input, method);
    } else {
      const message = "MethodCallParam, unexpected child";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }
    return undefined;
  }

  /** the argument without a name, "method( source )", issues are reported at the token. Returns the type of the argument */
  public static runUnnamed(child: ExpressionNode, token: AbstractToken, input: SyntaxInput,
                           method: IMethodDefinition | VoidType): AbstractType | undefined {
    if (!(method instanceof VoidType)) {
      if (method.getParameters().getImporting().length === 0) {
        const message = "Method \"" + method.getName() + "\" has no importing parameters";
        input.issues.push(syntaxIssue(input, token, message));
        return;
      } else if (method.getParameters().getRequiredParameters().length > 1) {
        const message = "Method \"" + method.getName() + "\" has more than one importing or changing parameter";
        input.issues.push(syntaxIssue(input, token, message));
        return;
      }
    }
    let targetType: AbstractType | undefined = undefined;
    let parameter: TypedIdentifier | undefined = undefined;
    if (!(method instanceof VoidType)) {
      const name = method.getParameters().getDefaultImporting();
      if (name === undefined) {
        const message = "No default importing parameter";
        input.issues.push(syntaxIssue(input, token, message));
        return;
      }
      for (const i of method.getParameters().getImporting()) {
        if (i.getName().toUpperCase() === name) {
          targetType = i.getType();
          parameter = i;
          break;
        }
      }
    } else {
      targetType = method;
    }
    let sourceType: AbstractType | undefined = undefined;
    if (child.get() instanceof Expressions.Source) {
      sourceType = Source.runSyntax(child, {...input, actualParameter: child}, targetType);
      if (checkOffsetLength(child, sourceType, method, input)) {
        return;
      }
    } else if (child.get() instanceof Expressions.ConstantString) {
      sourceType = Constant.runSyntax(child);
    }

    if (sourceType === undefined) {
      const message = "No source type determined, method source";
      input.issues.push(syntaxIssue(input, token, message));
      return;
    } else if (checkTextSymbol(child, targetType, input)) {
      return;
    } else if (checkHeaderLine(child, sourceType, targetType, method, input)) {
      return;
    } else if (checkStringExpression(child, sourceType, parameter?.getName(), targetType, method, input)) {
      return;
    } else if (method instanceof BuiltInMethod
        && targetType instanceof TableType
        && sourceType instanceof DataType) {
      // "data" is generic, but not generic enough to be an internal table, eg. "lines( <fs> )"
      const message = `"${child.concatTokens()}" is not an internal table`;
      input.issues.push(syntaxIssue(input, token, message));
      return;
    } else if (this.isAssignable(sourceType, targetType, child, method, input) === false) {
      const message = "Method parameter type not compatible";
      input.issues.push(syntaxIssue(input, token, message));
      return;
    } else if (new TypeUtils(input.scope).checkReferenceCompatible(child, sourceType, parameter, method, input)) {
      return;
    }
    return sourceType;
  }

  // "abs( val = i )" is expected to be a syntax error. The argument of boolc( ) is a logical expression,
  // where "a = b" is a comparison, which parses as a named argument before 7.02
  private static takesOnlyUnnamedArgument(method: IMethodDefinition | VoidType): method is BuiltInMethod {
    return method instanceof BuiltInMethod
      && method.getName().toUpperCase() !== "BOOLC"
      && BuiltIn.hasUnnamedArgument(method.getName());
  }

  private static isAssignable(sourceType: AbstractType, targetType: AbstractType | undefined, child: ExpressionNode,
                              method: IMethodDefinition | VoidType, input: SyntaxInput): boolean {
    return method instanceof BuiltInMethod
      ? new TypeUtils(input.scope).isAssignableBuiltin(sourceType, targetType, child, method.acceptsCharacterLikeStructure(),
                                                       method.convertsEnumerated())
      : isSourceCompatible(child, sourceType, targetType, input);
  }
}
