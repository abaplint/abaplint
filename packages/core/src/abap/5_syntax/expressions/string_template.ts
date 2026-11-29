import {ExpressionNode, TokenNode} from "../../nodes";
import {AnyType, CLikeType, CharacterType, DecFloat16Type, DecFloat34Type, DecFloatType, FloatType, Integer8Type, IntegerType, NumericGenericType, NumericType, PackedType, StringType, StructureType, UTCLongType, UnknownType, VoidType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {Dynamic} from "./dynamic";
import {TypeUtils} from "../_type_utils";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import * as Tokens from "../../1_lexer/tokens";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {BuiltInCall} from "../_builtin_call";

export class StringTemplate {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput): AbstractType {
    const typeUtils = new TypeUtils(input.scope);
    const ret = StringType.get();

    for (const child of node.getChildren()) {
      if (child instanceof ExpressionNode && child.get() instanceof Expressions.StringTemplateSource) {
        const s = child.findDirectExpression(Expressions.Source);
        checkParenthesizedOperand(s, input);
        const type = Source.runSyntax(s, input, ret);
        if (type === undefined) {
          const message = "No target type determined";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        } else if ((typeUtils.isCharLike(type) === false
          && typeUtils.isHexLike(type) === false
          && !(type instanceof UTCLongType))
          || type instanceof StructureType) {
          const message = "String template, not character like, " + type.constructor.name;
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }

        const format = child.findDirectExpression(Expressions.StringTemplateFormatting);
        const formatConcat = format?.concatTokens();
        for (const formatSource of format?.findDirectExpressions(Expressions.Source) || []) {
          Source.runSyntax(formatSource, input);
        }
        for (const dynamic of format?.findDirectExpressions(Expressions.Dynamic) || []) {
          Dynamic.runSyntax(dynamic, input);
        }

        if (format
          && formatConcat?.includes("ALPHA = ")
          && !(type instanceof UnknownType)
          && !(type instanceof VoidType)
          && !(type instanceof StringType)
          && !(type instanceof CLikeType)
          && !(type instanceof CharacterType)
          && !(type instanceof NumericGenericType)
          && !(type instanceof NumericType)
          && !(type instanceof AnyType)) {
          const message = `Cannot apply ALPHA to this type (${type.constructor.name})`;
          input.issues.push(syntaxIssue(input, format.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }

        if (format) {
          const message = this.checkStyleExponent(format, type, this.isCalculated(s, input));
          if (message) {
            input.issues.push(syntaxIssue(input, format.getFirstToken(), message));
            return VoidType.get(CheckSyntaxKey);
          }
        }
      } else if (child instanceof TokenNode) {
        const token = child.get();
        if (token instanceof Tokens.StringTemplate
          || token instanceof Tokens.StringTemplateBegin
          || token instanceof Tokens.StringTemplateMiddle
          || token instanceof Tokens.StringTemplateEnd) {
          const issue = this.validateEscapeSequences(token.getStr(), input, child);
          if (issue) {
            input.issues.push(issue);
            return VoidType.get(CheckSyntaxKey);
          }
        }
      }
    }

    return ret;
  }

  private static checkStyleExponent(format: ExpressionNode, type: AbstractType, calculated: boolean): string | undefined {
    // option name -> the node following "=", only keyword options are direct tokens
    const children = format.getChildren();
    const options: {[name: string]: ExpressionNode | TokenNode | undefined} = {};
    for (let i = 0; i < children.length - 1; i++) {
      const c = children[i];
      if (c instanceof TokenNode && children[i + 1].concatTokens() === "=") {
        options[c.concatTokens().toUpperCase()] = children[i + 2];
      }
    }

    const style = options["STYLE"];
    if (style !== undefined && options["SIGN"] !== undefined) {
      return "STYLE cannot be combined with SIGN";
    }

    if (options["EXPONENT"] !== undefined) {
      if (style instanceof TokenNode && style.concatTokens().toUpperCase() !== "SCIENTIFIC") {
        return "EXPONENT can only be combined with STYLE = SCIENTIFIC";
      }
      const floating = type instanceof FloatType
        || type instanceof DecFloatType
        || type instanceof DecFloat16Type
        || type instanceof DecFloat34Type;
      const generic = type instanceof UnknownType
        || type instanceof VoidType
        || type instanceof AnyType
        || type instanceof NumericGenericType;
      const numeric = floating
        || type instanceof IntegerType
        || type instanceof Integer8Type
        || type instanceof PackedType;
      // STYLE = SCIENTIFIC, also a dynamic STYLE, takes every numeric type. Without STYLE, an arithmetic
      // expression or a numeric function takes EXPONENT whatever its type, a data object only if it is floating point
      const ok = generic || floating
        || (numeric && style !== undefined)
        || (calculated && style === undefined);
      if (ok === false) {
        return `Cannot apply EXPONENT to this type (${type.constructor.name})`;
      }
    }

    return undefined;
  }

  // an arithmetic expression, "i + 1", or a numeric built-in function, "abs( p )", not a data object or a literal
  private static isCalculated(source: ExpressionNode | undefined, input: SyntaxInput): boolean {
    if (source === undefined) {
      return false;
    }
    if (source.findDirectExpression(Expressions.ArithOperator) !== undefined) {
      return true;
    }
    const call = BuiltInCall.fromSource(source, input);
    return call !== undefined && BuiltInCall.isNumeric(call);
  }

  private static validateEscapeSequences(str: string, input: SyntaxInput, node: TokenNode) {
    // Valid escape sequences in ABAP string templates: \|, \{, \}, \\, \n, \r, \t
    const validEscapes = new Set(["\\|", "\\{", "\\}", "\\\\", "\\n", "\\r", "\\t"]);

    for (let i = 0; i < str.length; i++) {
      if (str[i] === "\\") {
        const escape = str.substring(i, i + 2);
        if (!validEscapes.has(escape)) {
          return syntaxIssue(input, node.getFirstToken(), `Invalid escape sequence "${escape}" in string template`);
        }
        i++; // skip the next character as it's part of the escape sequence
      }
    }
    return undefined;
  }
}