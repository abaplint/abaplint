import {ExpressionNode, TokenNode} from "../../nodes";
import {AnyType, CGenericType, CLikeType, CSequenceType, CharacterType, DataType, DecFloatType, EnumType, NumericGenericType, NumericType,
  PGenericType, PackedType, SimpleType, StringType, StructureType, UTCLongType, UnknownType, VoidType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {Dynamic} from "./dynamic";
import {TypeUtils} from "../_type_utils";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import * as Tokens from "../../1_lexer/tokens";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {BuiltInCall} from "../_builtin_call";
import {EnumType} from "../../types/basic/enum_type";

// options with keywords, "ALIGN = LEFT", their value can also be given dynamically
const KEYWORD_OPTIONS = ["ALIGN", "CASE", "SIGN", "ZERO", "XSD", "STYLE", "ALPHA", "NUMBER", "DATE", "TIME", "TIMESTAMP"];
const CONSTRUCTOR_KEYWORDS = ["CONV", "VALUE", "COND", "SWITCH", "REF", "EXACT", "CAST", "NEW", "CORRESPONDING", "REDUCE", "FILTER"];

export class StringTemplate {
  private static readonly XSD_EXCLUDES = ["SIGN", "EXPONENT", "STYLE", "CURRENCY", "NUMBER", "DECIMALS", "COUNTRY",
    "ALPHA", "DATE", "TIME", "TIMESTAMP", "TIMEZONE"];

  public static runSyntax(node: ExpressionNode, input: SyntaxInput): AbstractType {
    const typeUtils = new TypeUtils(input.scope);
    const ret = StringType.get();

    for (const child of node.getChildren()) {
      if (child instanceof ExpressionNode && child.get() instanceof Expressions.StringTemplateSource) {
        const s = child.findDirectExpression(Expressions.Source);
        checkParenthesizedOperand(s, input);
        // the embedded expression gives # no type, "|{ COND #( ... ) }|"
        const type = Source.runSyntax(s, input);
        const underivable = this.findUnderivable(s);
        if (underivable !== undefined) {
          const message = `No type can be derived for "${underivable.concatTokens().toUpperCase()} #" in a string template`;
          input.issues.push(syntaxIssue(input, underivable.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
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
        const valueIssue = format ? this.checkOptionValues(format, input) : undefined;
        if (valueIssue) {
          input.issues.push(syntaxIssue(input, valueIssue.node.getFirstToken(), valueIssue.message));
          return VoidType.get(CheckSyntaxKey);
        }
        const blankParen = format ? this.findBlankDynamic(format) : undefined;
        if (blankParen) {
          const message = "Dynamic format option, no blanks inside the parentheses: \"(dobj)\"";
          input.issues.push(syntaxIssue(input, blankParen, message));
          return VoidType.get(CheckSyntaxKey);
        }

        // an enumerated type has no asXML representation
        if (format?.findDirectTokenByText("XSD") && type instanceof EnumType) {
          const message = `Cannot apply XSD to this type (${type.constructor.name})`;
          input.issues.push(syntaxIssue(input, format.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }

        if (format
          && formatConcat?.includes("ALPHA = ")
          && !(type instanceof UnknownType)
          && !(type instanceof VoidType)
          && !(type instanceof StringType)
          && !(type instanceof CLikeType)
          && !(type instanceof CharacterType)
          && !(type instanceof CGenericType)
          && !(type instanceof CSequenceType)
          && !(type instanceof SimpleType)
          && !(type instanceof NumericType)
          && !(type instanceof AnyType)
          && !(type instanceof DataType)) {
          const message = `Cannot apply ALPHA to this type (${type.constructor.name})`;
          input.issues.push(syntaxIssue(input, format.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }

        if (format && this.hasOption(format, "NUMBER") && this.isGenericNotNumeric(type)) {
          const message = "Format directive \"NUMBER\" cannot be applied to the embedded expression, its static type is generic";
          input.issues.push(syntaxIssue(input, format.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }

        if (format) {
          const message = this.checkCombinations(format, type, this.isCalculated(s, input));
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

  // a string template gives # no type: "|{ CONV #( n ) }|" and "|{ VALUE #( ) }|", also as an operand,
  // "|{ 1 + CONV #( i ) }|". EXACT, COND, SWITCH and REDUCE take the type of their own operands instead.
  // Returns the keyword
  private static findUnderivable(source: ExpressionNode | undefined): TokenNode | undefined {
    const children = source?.getChildren() || [];
    for (let i = 1; i < children.length; i++) {
      const previous = children[i - 1];
      const child = children[i];
      if (child.get() instanceof Expressions.TypeNameOrInfer
          && child.concatTokens() === "#"
          && previous instanceof TokenNode
          && ["CONV", "VALUE"].includes(previous.concatTokens().toUpperCase())) {
        if (previous.concatTokens().toUpperCase() === "VALUE" && this.isTableExpressionBody(children[i + 2])) {
          continue;
        }
        return previous;
      } else if (child instanceof ExpressionNode
          && child.get() instanceof Expressions.Source
          && (previous.get() instanceof Expressions.ArithOperator || previous.concatTokens() === "&&")) {
        // the operand after an operator, not the argument of a constructor expression
        return this.findUnderivable(child);
      }
    }
    return undefined;
  }

  // "VALUE #( itab[ 1 ]-comp OPTIONAL )", with a single table expression VALUE takes the row type of the
  // table, or of the chaining, when the operand position gives no type
  private static isTableExpressionBody(body: ExpressionNode | TokenNode | undefined): boolean {
    if (!(body instanceof ExpressionNode) || !(body.get() instanceof Expressions.ValueBody)) {
      return false;
    }
    const first = body.getFirstChild();
    if (!(first instanceof ExpressionNode)
        || !(first.get() instanceof Expressions.Source)
        || first.getChildren().length !== 1) {
      return false;
    }
    return first.findDirectExpression(Expressions.FieldChain)?.findDirectExpression(Expressions.TableExpression) !== undefined;
  }

  // an option with keywords, like ALIGN or CASE, takes the value dynamically as "(dobj)", with the parenthesis
  // directly around the data object, "ALIGN = ( c )" is expected to be a syntax error. Options without
  // keywords, like WIDTH, take a numeric or character expression, where "( n )" is fine
  private static findBlankDynamic(format: ExpressionNode) {
    const children = format.getChildren();
    for (let i = 2; i < children.length; i++) {
      const c = children[i];
      if (c instanceof ExpressionNode
          && c.get() instanceof Expressions.Source
          && children[i - 1].concatTokens() === "="
          && KEYWORD_OPTIONS.includes(children[i - 2].concatTokens().toUpperCase())
          && c.getFirstToken() instanceof Tokens.WParenLeftW) {
        return c.getFirstToken();
      }
    }
    return undefined;
  }

  // runs the syntax of the option values and checks them, returns the first problem
  private static checkOptionValues(format: ExpressionNode, input: SyntaxInput): {node: ExpressionNode, message: string} | undefined {
    let issue: {node: ExpressionNode, message: string} | undefined = undefined;
    const children = format.getChildren();
    for (let i = 2; i < children.length; i++) {
      const value = children[i];
      if (!(value instanceof ExpressionNode) || children[i - 1].concatTokens() !== "=") {
        continue;
      }
      const option = children[i - 2].concatTokens().toUpperCase();
      let type: AbstractType | undefined = undefined;
      if (value.get() instanceof Expressions.Dynamic) {
        type = Dynamic.runSyntax(value, input);
      } else if (value.get() instanceof Expressions.Source) {
        type = Source.runSyntax(value, input);
        // "ALIGN = ( dobj )" with blanks is reported by findBlankDynamic
        if (issue === undefined
            && KEYWORD_OPTIONS.includes(option)
            && !(value.getFirstToken() instanceof Tokens.WParenLeftW)
            && !this.isKeywordOptionSource(value, input)) {
          issue = {node: value, message: this.keywordOptionMessage(option, value)};
        } else if (issue === undefined && option === "PAD" && !this.isPadDataObject(value, type)) {
          issue = {node: value, message: "PAD takes a data object of type c or string"};
        }
      }
      // the value is converted to a number
      if (issue === undefined
          && type instanceof UTCLongType
          && (KEYWORD_OPTIONS.includes(option) || ["WIDTH", "DECIMALS", "EXPONENT"].includes(option))) {
        issue = {node: value, message: `The value of ${option} cannot be converted to a number, ${type.constructor.name}`};
      }
    }
    return issue;
  }

  // after an option with keywords, like ALIGN, a data object without parentheses is taken for an unknown keyword,
  // only a functional method call, a constructor expression or a table expression is evaluated.
  // Not a built-in function or an arithmetic expression
  private static isKeywordOptionSource(source: ExpressionNode, input: SyntaxInput): boolean {
    const children = source.getChildren();
    const first = children[0];
    if (source.findDirectExpression(Expressions.ArithOperator) !== undefined
        || source.findDirectTokenByText("&&") !== undefined) {
      return false;
    } else if (first instanceof TokenNode) {
      return CONSTRUCTOR_KEYWORDS.includes(first.concatTokens().toUpperCase());
    } else if (first.get() instanceof Expressions.MethodCallChain) {
      return BuiltInCall.fromChain(first as ExpressionNode, input) === undefined;
    } else if (first.get() instanceof Expressions.FieldChain) {
      return (first as ExpressionNode).findDirectExpression(Expressions.TableExpression) !== undefined;
    }
    return false;
  }

  private static keywordOptionMessage(option: string, source: ExpressionNode): string {
    const first = source.getFirstChild()?.get();
    if (source.getChildren().length === 1
        && (first instanceof Expressions.FieldChain || first instanceof Expressions.Constant)) {
      return `Unknown format "${source.concatTokens().toUpperCase()}" for ${option}, a data object goes in parentheses, "(dobj)"`;
    }
    return `${option} takes a keyword, "(dobj)", a functional method call, a constructor expression or a table expression`;
  }

  // PAD takes a data object, a literal, a text symbol, a field or a field symbol, of type c or string
  private static isPadDataObject(source: ExpressionNode, type: AbstractType | undefined): boolean {
    // a dereference, "ref->*", is a sibling of the field chain
    const children = source.getChildren().filter(c => !(c.get() instanceof Expressions.Dereference));
    const first = children[0];
    if (children.length !== 1 || !(first instanceof ExpressionNode)) {
      return false;
    } else if (first.get() instanceof Expressions.FieldChain
        && first.findDirectExpression(Expressions.TableExpression) !== undefined) {
      return false;
    } else if (first.get() instanceof Expressions.Constant
        && first.findDirectExpression(Expressions.Integer) !== undefined) {
      return false;
    } else if (!(first.get() instanceof Expressions.FieldChain)
        && !(first.get() instanceof Expressions.Constant)
        && !(first.get() instanceof Expressions.TextElement)) {
      return false;
    }
    return type === undefined
      || type instanceof CharacterType
      || type instanceof StringType
      || type instanceof CLikeType
      || type instanceof CSequenceType
      || type instanceof CGenericType
      || type instanceof SimpleType
      || type instanceof AnyType
      || type instanceof DataType
      || type instanceof UnknownType
      || type instanceof VoidType;
  }

  private static hasOption(format: ExpressionNode, name: string): boolean {
    const children = format.getChildren();
    for (let i = 0; i < children.length - 1; i++) {
      const c = children[i];
      if (c instanceof TokenNode
          && c.concatTokens().toUpperCase() === name
          && children[i + 1].concatTokens() === "=") {
        return true;
      }
    }
    return false;
  }

  // NUMBER takes an operand whose static type is numeric, a system refuses a generic one like
  // any, data, simple, clike or csequence, even when the data object at runtime is numeric
  private static isGenericNotNumeric(type: AbstractType): boolean {
    return type instanceof AnyType
      || type instanceof DataType
      || type instanceof SimpleType
      || type instanceof CLikeType
      || type instanceof CSequenceType;
  }

  private static checkCombinations(format: ExpressionNode, type: AbstractType, calculated: boolean): string | undefined {
    // option name -> the node following "=", only keyword options are direct tokens
    const children = format.getChildren();
    const options: {[name: string]: ExpressionNode | TokenNode | undefined} = {};
    for (let i = 0; i < children.length - 1; i++) {
      const c = children[i];
      if (c instanceof TokenNode && children[i + 1].concatTokens() === "=") {
        options[c.concatTokens().toUpperCase()] = children[i + 2];
      }
    }

    // XSD excludes these whatever its value, also XSD = NO and a dynamic value
    if (options["XSD"] !== undefined) {
      const excluded = StringTemplate.XSD_EXCLUDES.find(o => options[o] !== undefined);
      if (excluded !== undefined) {
        return `XSD cannot be combined with ${excluded}`;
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
      const floating = TypeUtils.isFloatingPoint(type) || type instanceof DecFloatType;
      const generic = type instanceof UnknownType || type instanceof VoidType;
      const numeric = floating || TypeUtils.isNumeric(type) || this.isGenericNumeric(type);
      // STYLE = SCIENTIFIC, also a dynamic STYLE, takes every numeric type. Without STYLE, an arithmetic
      // expression or a numeric function takes EXPONENT whatever its type, a data object only if it is floating point
      const ok = generic || floating
        || (numeric && style !== undefined)
        || (calculated && style === undefined);
      if (ok === false) {
        return `Cannot apply EXPONENT to this type (${type.constructor.name})`;
      }
    }

    const notApplicable = this.findNotApplicable(options, type);
    if (notApplicable !== undefined) {
      return `Cannot apply ${notApplicable} to this type (${type.constructor.name})`;
    }

    // ALPHA goes only with WIDTH and CASE
    if (options["ALPHA"] !== undefined) {
      const other = Object.keys(options).find(o => !["ALPHA", "WIDTH", "CASE"].includes(o));
      if (other !== undefined) {
        return `ALPHA cannot be combined with ${other}`;
      }
    }

    return undefined;
  }

  // SIGN, ZERO, STYLE and DECIMALS take a numeric operand, DECIMALS also utclong. A generic operand only if every
  // type it can have is numeric: numeric, p and decfloat, not data, any, simple, clike or csequence.
  // TIMESTAMP and TIMEZONE do not take i, int8, a floating point number or a packed number of another type than
  // a time stamp. Returns the option
  private static findNotApplicable(options: {[name: string]: unknown}, type: AbstractType): string | undefined {
    if (type instanceof UnknownType || type instanceof VoidType || type instanceof EnumType) {
      return undefined;
    }
    const numeric = TypeUtils.isNumeric(type) || this.isGenericNumeric(type);
    for (const option of ["SIGN", "ZERO", "STYLE", "DECIMALS"]) {
      if (options[option] !== undefined
          && numeric === false
          && !(option === "DECIMALS" && type instanceof UTCLongType)) {
        return option;
      }
    }
    const notTimestamp = (TypeUtils.isNumeric(type) && !(type instanceof PackedType))
      || type instanceof DecFloatType
      || (type instanceof PackedType && !this.isTimestampPacked(type));
    for (const option of ["TIMESTAMP", "TIMEZONE"]) {
      if (options[option] !== undefined && notTimestamp) {
        return option;
      }
    }
    return undefined;
  }

  private static isGenericNumeric(type: AbstractType): boolean {
    return type instanceof NumericGenericType || type instanceof PGenericType || type instanceof DecFloatType;
  }

  // the types of TIMESTAMP and TIMESTAMPL
  private static isTimestampPacked(type: PackedType): boolean {
    return (type.getLength() === 8 && type.getDecimals() === 0)
      || (type.getLength() === 11 && type.getDecimals() === 7);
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