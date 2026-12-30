import {AbstractToken} from "../../1_lexer/tokens/abstract_token";
import {DataReference, StringType, StructureType, TableType, VoidType} from "../../types/basic";
import * as Expressions from "../../2_statements/expressions";
import {IMethodDefinition} from "../../types/_method_definition";
import {ExpressionNode, TokenNode} from "../../nodes";
import {InlineData} from "./inline_data";
import {Target} from "./target";
import {AbstractType} from "../../types/basic/_abstract_type";
import {INode} from "../../nodes/_inode";
import {Source} from "./source";
import {TypeUtils} from "../_type_utils";
import {CheckSyntaxKey, SyntaxInput, checkSuppliedOnce, syntaxIssue} from "../_syntax_input";
import {AssertError} from "../assert_error";
import {FieldChain} from "./field_chain";
import {ReferenceType} from "../_reference";
import {checkOffsetLength} from "./_check_offset_length";
import {checkTextSymbol} from "./_check_text_symbol";
import {checkHeaderLine} from "./_check_header_line";
import {checkStringExpression} from "./_check_string_expression";
import {isSourceCompatible, isSubstringCompatible} from "../_substring_parameter";
import {BuiltInMethod} from "../_builtin";
import {EnumType} from "../../types/basic/enum_type";
import {UTCLongType} from "../../types/basic/utc_long_type";

interface IListItemT {
  name: string;
  nameToken: AbstractToken;
  target: ExpressionNode;
  targetType: AbstractType | undefined;
}

interface IListItemS {
  name: string;
  nameToken: AbstractToken;
  source: ExpressionNode;
  sourceType: AbstractType | undefined;
}

/** an actual parameter as the call supplies it, collected for a check against a method found later */
export interface ISuppliedParameter {
  kind: "EXPORTING" | "IMPORTING" | "CHANGING" | "RECEIVING";
  /** undefined for RECEIVING without a name */
  name: string | undefined;
  token: AbstractToken;
  node: ExpressionNode;
  /** undefined for an inline declaration */
  type: AbstractType | undefined;
}

function normalizeParameterName(name: string): string {
  return name.replace(/^!/, "").toUpperCase();
}

// nmax( ) and nmin( ) compare numbers, and dec, prec and mode of round( ) and rescale( ) are converted to i,
// a utclong cannot be converted into a number, but these parameters are typed "simple"
function isNotConvertibleToNumber(method: IMethodDefinition, type: AbstractType | undefined): boolean {
  if (!(method instanceof BuiltInMethod)) {
    return false;
  }
  const name = method.getName().toUpperCase();
  if (["NMAX", "NMIN"].includes(name)) {
    return type instanceof UTCLongType;
  } else if (["ROUND", "RESCALE"].includes(name)) {
    return type instanceof UTCLongType || TypeUtils.isReference(type);
  }
  return false;
}

// the result of a constructor expression passed to cmax( ) or cmin( ) is converted to string,
// also where it is not character-like, "cmax( val1 = CONV i( c ) val2 = s )"
function isConvertedToString(method: IMethodDefinition, source: ExpressionNode, type: AbstractType | undefined): boolean {
  if (!(method instanceof BuiltInMethod) || !["CMAX", "CMIN"].includes(method.getName().toUpperCase())) {
    return false;
  }
  const first = source.getFirstChild();
  if (!(first instanceof TokenNode)
      || !["COND", "CONV", "EXACT", "REDUCE", "SWITCH", "VALUE"].includes(first.concatTokens().toUpperCase())
      // not the first operand of a calculation
      || source.findDirectExpression(Expressions.ArithOperator) !== undefined) {
    return false;
  }
  return !(type instanceof StructureType || type instanceof TableType || TypeUtils.isReference(type));
}

// case of to_mixed( ) and from_mixed( ) is expected to be a character-like data object of fixed length,
// a field or a text field literal of any length, not a string, a string expression or a function result
function isNotFixedLengthCase(method: IMethodDefinition, name: string,
                              source: ExpressionNode, type: AbstractType | undefined): boolean {
  if (!(method instanceof BuiltInMethod)
      || !["TO_MIXED", "FROM_MIXED"].includes(method.getName().toUpperCase())
      || name !== "CASE") {
    return false;
  }
  const children = source.getChildren();
  if (children.length !== 1) {
    return true;
  }
  const child = children[0];
  if (child.get() instanceof Expressions.Constant) {
    return child.getFirstToken().getStr().startsWith("'") === false;
  } else if (child.get() instanceof Expressions.FieldChain || child.get() instanceof Expressions.TextElement) {
    return type instanceof StringType || type instanceof EnumType;
  }
  return true;
}

export class MethodParameters {

  private requiredParameters: Set<string> | undefined = undefined;
  /** when set, every actual parameter is added, with its name and type */
  public supplied: ISuppliedParameter[] | undefined = undefined;

  public runSyntax(node: INode, input: SyntaxInput, method: IMethodDefinition | VoidType): void {
    if (!(node.get() instanceof Expressions.MethodParameters)) {
      throw new AssertError("MethodParameters, unexpected input");
    }

    const children = node.getChildren().slice();
    if (method instanceof VoidType) {
      this.requiredParameters = new Set();
    } else {
      this.requiredParameters = new Set(method.getParameters().getRequiredParameters().map(i => i.getName().toUpperCase()));
    }

    while (children.length > 0) {
      const name = children.shift()?.getFirstToken().getStr().toUpperCase();
      switch (name) {
        case "EXPORTING":
          this.checkExporting(children.shift()!, input, method, false);
          break;
        case "IMPORTING":
          this.checkImporting(children.shift()!, input, method);
          break;
        case "CHANGING":
          this.checkChanging(children.shift()!, input, method);
          break;
        case "RECEIVING":
          this.checkReceiving(children.shift()!, input, method);
          break;
        case "EXCEPTIONS":
          {
            // todo, old style exceptions
            const node = children.shift()! as ExpressionNode;
            const exceptions = node.findFirstExpression(Expressions.ParameterException);
            for (const s of exceptions?.findAllExpressions(Expressions.SimpleFieldChain) || []) {
              FieldChain.runSyntax(s, input, ReferenceType.DataReadReference);
            }
          }
          break;
        default:
          throw new AssertError("MethodParameters, unexpected token, " + name);
      }
    }

    this.reportErrors(node, input);
  }

///////////////////////

  private checkReceiving(node: INode, input: SyntaxInput, method: IMethodDefinition | VoidType) {

    const returning = method instanceof VoidType ? undefined : method.getParameters().getReturning();
    const type = method instanceof VoidType ? method : returning?.getType();
    if (type === undefined) {
      const message = "Method does not have a returning parameter";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    } else if (!(node instanceof ExpressionNode)) {
      const message = "checkReceiving, not an expression node";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    const nameNode = node.findDirectExpression(Expressions.ParameterName);
    const name = nameNode === undefined ? undefined : normalizeParameterName(nameNode.getFirstToken().getStr());
    if (returning !== undefined && name !== undefined && returning.getName().toUpperCase() !== name) {
      const message = "Method returning parameter \"" + name + "\" does not exist";
      input.issues.push(syntaxIssue(input, nameNode!.getFirstToken(), message));
      return;
    }

    const target = node.findDirectExpression(Expressions.Target);
    const inline = target?.findDirectExpression(Expressions.InlineData);
    if (inline) {
      InlineData.runSyntax(inline, input, type);
    } else if (target) {
      const targetType = Target.runSyntax(target, input);
      this.supplied?.push({kind: "RECEIVING", name, token: nameNode?.getFirstToken() ?? target.getFirstToken(),
        node: target, type: targetType});
      if (targetType && new TypeUtils(input.scope).isAssignable(type, targetType) === false) {
        const message = "Method returning value not type compatible";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }
  }

  private checkImporting(node: INode, input: SyntaxInput, method: IMethodDefinition | VoidType) {
    for (const item of this.parameterListT(node, input)) {
      const isInline = item.target.findDirectExpression(Expressions.InlineData) !== undefined;
      this.supplied?.push({kind: "IMPORTING", name: item.name, token: item.nameToken, node: item.target,
        type: isInline ? undefined : item.targetType});
      let parameterType: AbstractType | undefined;
      if (method instanceof VoidType) {
        parameterType = method;
      } else {
        const parameter = method.getParameters().getExporting().find(p => p.getName().toUpperCase() === item.name);
        if (parameter === undefined) {
          const message = "Method exporting parameter \"" + item.name + "\" does not exist";
          input.issues.push(syntaxIssue(input, item.nameToken, message));
          return;
        }
        parameterType = parameter.getType();
      }

      const inline = item.target.findDirectExpression(Expressions.InlineData);
      if (inline) {
        InlineData.runSyntax(inline, input, parameterType);
      } else if (item.targetType === undefined) {
        const message = "Could not determine target type";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      } else if ((isSubstringCompatible(parameterType, item.target, input)
          ?? new TypeUtils(input.scope).isAssignableStrict(parameterType, item.targetType)) === false) {
        const message = "Method parameter type not compatible, " + item.name;
        input.issues.push(syntaxIssue(input, item.nameToken, message));
        return;
      }
    }
  }

  private checkChanging(node: INode, input: SyntaxInput, method: IMethodDefinition | VoidType) {
    for (const item of this.parameterListT(node, input)) {
      this.supplied?.push({kind: "CHANGING", name: item.name, token: item.nameToken, node: item.target, type: item.targetType});
      if (item.target.findFirstExpression(Expressions.InlineData) !== undefined) {
        const message = "CHANGING cannot be inlined";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }

      let parameterType: AbstractType | undefined;
      if (method instanceof VoidType) {
        parameterType = method;
      } else {
        const parameter = method.getParameters().getChanging().find(p => p.getName().toUpperCase() === item.name);
        if (parameter === undefined) {
          const message = "Method changing parameter \"" + item.name + "\" does not exist";
          input.issues.push(syntaxIssue(input, item.nameToken, message));
          return;
        }
        parameterType = parameter.getType();
      }
      // the parameter is supplied, even if its type is wrong
      this.requiredParameters?.delete(item.name);

      const typeUtils = new TypeUtils(input.scope);
      if (item.targetType && ((isSubstringCompatible(parameterType, item.target, input)
          ?? typeUtils.isAssignableStrict(parameterType, item.targetType)) === false
          // a CHANGING parameter is read and written, so a data reference is checked in both directions
          || (parameterType instanceof DataReference && item.targetType instanceof DataReference
            && typeUtils.isAssignableStrict(item.targetType, parameterType) === false))) {
        const message = "Method parameter type not compatible, " + item.name;
        input.issues.push(syntaxIssue(input, item.nameToken, message));
        return;
      }
    }
  }

  public checkExporting(node: INode, input: SyntaxInput,
                        method: IMethodDefinition | VoidType, errors = true,
                        types?: Map<string, AbstractType>): void {

    const items = this.parameterListS(node, input, method);
    for (const item of items) {
      if (item.sourceType !== undefined) {
        types?.set(item.name, item.sourceType);
      }
      this.supplied?.push({kind: "EXPORTING", name: item.name, token: item.nameToken, node: item.source, type: item.sourceType});
    }
    if (method instanceof VoidType) {
      return;
    }

    const allImporting = method.getParameters().getImporting();
    if (this.requiredParameters === undefined) {
      this.requiredParameters = new Set(method.getParameters().getRequiredParameters().map(i => i.getName().toUpperCase()));
    }

    const typeUtils = new TypeUtils(input.scope);
    const assignable = method instanceof BuiltInMethod
      ? (source: AbstractType | undefined, target: AbstractType | undefined, node: ExpressionNode) =>
        typeUtils.isAssignableBuiltin(source, target, node, method.acceptsCharacterLikeStructure(), method.convertsEnumerated())
      : (source: AbstractType | undefined, target: AbstractType | undefined, node: ExpressionNode) =>
        isSourceCompatible(node, source, target, input);
    for (const item of items) {
      const parameter = allImporting.find(p => p.getName().toUpperCase() === item.name);
      if (parameter === undefined) {
        const message = "Method importing parameter \"" + item.name + "\" does not exist";
        input.issues.push(syntaxIssue(input, item.nameToken, message));
        continue;
      }
      // the parameter is supplied, even if its type is wrong
      this.requiredParameters.delete(item.name);
      if (checkTextSymbol(item.source, parameter.getType(), input)) {
        return;
      } else if (checkHeaderLine(item.source, item.sourceType, parameter.getType(), method, input)) {
        return;
      } else if (checkStringExpression(item.source, item.sourceType, item.name, parameter.getType(), method, input)) {
        return;
      } else if ((isConvertedToString(method, item.source, item.sourceType) === false
            && assignable(item.sourceType, parameter.getType(), item.source) === false)
          || isNotConvertibleToNumber(method, item.sourceType)
          || isNotFixedLengthCase(method, item.name, item.source, item.sourceType)) {
        const message = "Method parameter type not compatible, " + item.name;
        input.issues.push(syntaxIssue(input, item.nameToken, message));
        return;
      } else if (new TypeUtils(input.scope).checkReferenceCompatible(item.source, item.sourceType, parameter, method, input)) {
        return;
      }
    }

    if (errors === true) {
      this.reportErrors(node, input);
    }
  }

  private reportErrors(node: INode, input: SyntaxInput) {
    for (const r of this.requiredParameters?.values() || []) {
      const message = `method parameter "${r}" must be supplied`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    }
  }

  private parameterListS(
    node: INode | undefined,
    input: SyntaxInput,
    method: IMethodDefinition | VoidType): IListItemS[] {

    if (node === undefined) {
      return [];
    } else if (!(node.get() instanceof Expressions.ParameterListS)) {
      throw new AssertError("parameterListS, unexpected node");
    }

    const ret: IListItemS[] = [];
    const supplied = new Set<string>();

    for (const c of node.getChildren()) {
      if (!(c.get() instanceof Expressions.ParameterS) || !(c instanceof ExpressionNode)) {
        throw new AssertError("parameterListS, unexpected node, child");
      }

      const nameNode = c.findDirectExpression(Expressions.ParameterName);
      const name = nameNode === undefined ? undefined : normalizeParameterName(nameNode.getFirstToken().getStr());
      if (name === undefined || nameNode === undefined) {
        throw new AssertError("parameterListS, no name determined");
      }
      checkSuppliedOnce(input, nameNode.getFirstToken(), name, supplied, "Method parameter");

      const source = c.findDirectExpression(Expressions.Source);
      if (source === undefined) {
        throw new AssertError("parameterListS, no source found");
      }

      let targetType: AbstractType | undefined = undefined;
      if (!(method instanceof VoidType)) {
        for (const i of method.getParameters().getImporting()) {
          if (i.getName().toUpperCase() === name) {
            targetType = i.getType();
            break;
          }
        }
      } else {
        targetType = method;
      }

      let sourceType = Source.runSyntax(source, input, targetType);

      checkOffsetLength(source, sourceType, method, input);

      if (sourceType === undefined) {
        if (method instanceof VoidType) {
          sourceType = method;
        } else {
          const message = "No source type determined for parameter " + name + " input";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          sourceType = VoidType.get(CheckSyntaxKey);
        }
      }

      ret.push({name, nameToken: nameNode.getFirstToken(), source, sourceType});
    }

    return ret;
  }

  private parameterListT(
    node: INode | undefined,
    input: SyntaxInput): IListItemT[] {

    if (node === undefined) {
      return [];
    } else if (!(node.get() instanceof Expressions.ParameterListT)) {
      throw new AssertError("parameterListT, unexpected node");
    }

    const ret: IListItemT[] = [];
    const supplied = new Set<string>();

    for (const c of node.getChildren()) {
      if (!(c.get() instanceof Expressions.ParameterT) || !(c instanceof ExpressionNode)) {
        throw new AssertError("parameterListT, unexpected node, child");
      }

      const nameNode = c.findDirectExpression(Expressions.ParameterName);
      const name = nameNode === undefined ? undefined : normalizeParameterName(nameNode.getFirstToken().getStr());
      if (name === undefined || nameNode === undefined) {
        throw new AssertError("parameterListT, no name determined");
      }
      checkSuppliedOnce(input, nameNode.getFirstToken(), name, supplied, "Method parameter");

      const target = c.findDirectExpression(Expressions.Target);
      if (target === undefined) {
        throw new AssertError("parameterListT, no target found");
      }

      const targetType = Target.runSyntax(target, input);

      ret.push({name, nameToken: nameNode.getFirstToken(), target, targetType});
    }

    return ret;
  }

}
