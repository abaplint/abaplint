import {ExpressionNode, TokenNode} from "../../nodes";
import {TableExpression} from "./table_expression";
import {AbstractToken} from "../../1_lexer/tokens/abstract_token";
import {Dash, InstanceArrow, ParenLeft} from "../../1_lexer/tokens";
import {AbstractType} from "../../types/basic/_abstract_type";
import * as Expressions from "../../2_statements/expressions";
import {MethodCallChain} from "./method_call_chain";
import {UnknownType} from "../../types/basic/unknown_type";
import {FieldChain} from "./field_chain";
import {VoidType, StringType, CharacterType, DataReference, ObjectReferenceType, FloatType, IntegerType, Integer8Type, PackedType, DecFloat16Type, DecFloat34Type, XSequenceType, XStringType, HexType, XGenericType, AnyType, CLikeType, CSequenceType, NumericGenericType, DecFloatType, DateType, TimeType, NumericType, DataType, UTCLongType, TableType, TableKeyType, TableAccessType, PGenericType, FloatingPointType, StructureType} from "../../types/basic";
import {EnumType} from "../../types/basic/enum_type";
import {Constant} from "./constant";
import {BasicTypes} from "../basic_types";
import {ComponentChain} from "./component_chain";
import {StringTemplate} from "./string_template";
import {ValueBody} from "./value_body";
import {NewObject} from "./new_object";
import {Cond} from "./cond";
import {ReduceBody} from "./reduce_body";
import {ReferenceType} from "../_reference";
import {SwitchBody} from "./switch_body";
import {CondBody} from "./cond_body";
import {ConvBody} from "./conv_body";
import {Let} from "./let";
import {FilterBody} from "./filter_body";
import {CorrespondingBody} from "./corresponding_body";
import {BuiltIn, BuiltInMethod} from "../_builtin";
import {BuiltInCall} from "../_builtin_call";
import {checkConcatenationParentheses, checkParenthesizedOperand, constructors} from "../_parenthesized_operand";
import {calculationOf, checkBitArithmetic} from "../_bit_arithmetic";
import {checkFirstCalculationOperand, checkNextCalculationOperand} from "../_character_function_operand";
import {prepareExact, recordOperandType} from "../_exact";
import {AttributeChain} from "./attribute_chain";
import {Dereference} from "./dereference";
import {offsetLengthType} from "./_substring";
import {dynamicComponentType} from "./_dynamic_component";
import {Cast} from "./cast";
import {TypedIdentifier} from "../../types/_typed_identifier";
import {TypeUtils} from "../_type_utils";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AssertError} from "../assert_error";
import {LanguageVersion, Release, releaseAtLeast} from "../../../version";
import {checkFunctionalCallParameters} from "./_check_functional_call";
import {checkBuiltinNumericArgument} from "./_check_string_expression";
import {checkRefOperandTyping, hasGenericLengthFieldSymbol} from "../_typing_check";
import {removeEscape} from "../../4_file_information/_identifier";

/*
* Type interference, valid scenarios:
* typed = VALUE #( ... ).         right hand side must follow left hand type
* DATA(bar) = VALUE type( ... ).  left gets the type of rigthand
* typed = VALUE type( ... ).      types must match and be compatible???
************* ERRORS *********
* VALUE #( ... ).                 syntax error
* DATA(bar) = VALUE #( ... ).     give error, no type can be derived
*/

// TODO: refactor all these method parameters to objects, this is getting messy
export class Source {
  // arguments of boolc( ), xsdbool( ) and the bool parameter of boolx( ) parsed as method calls, where a predicate function is allowed,
  // and operands where the caller has already reported the predicate function in more specific terms
  private static readonly logicalArguments = new WeakSet<ExpressionNode>();

  // the predicate function in this source is already reported by the caller, Source only checks its arguments
  public static predicateReported(source: ExpressionNode): void {
    this.logicalArguments.add(source);
  }

  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType?: AbstractType,
    writeReference = false,
    allowGenericDeference = false,
    readReference = true): AbstractType | undefined {

    if (node === undefined) {
      return undefined;
    }

    checkConcatenationParentheses(node, input);
    // the operands are still checked, for their own errors and references
    const bitArithmetic = checkBitArithmetic(node, input);

    const children = node.getChildren().slice();
    let first = children.shift();
    // a leading sign makes the operand part of a calculation, "- foo"
    let signed = false;
    // the type of a built-in function call that the grammar parses as part of the source, "bit-set( 1 )"
    let called: AbstractType | undefined = undefined;
    // a constructor expression which can be followed by an operator, "CONV i( 1 ) + foo"
    let constructed: {type: AbstractType | undefined} | undefined = undefined;

    if (this.isSign(first)) {
      const index = children.findIndex(c => this.isSign(c) === false);
      if (this.isConstructor(children[index])) {
        // "- CONV i( foo )", the constructor expression is an operand of a calculation, so the type of # is not derived
        // from the target
        signed = true;
        targetType = undefined;
        first = children[index];
        children.splice(0, index + 1);
      } else if (this.isBooleanFunction(children[index])) {
        // "- xsdbool( ... )", continue with the function to check its condition
        signed = true;
        first = children[index];
        children.splice(0, index + 1);
      } else if (bitArithmetic === true && children[index] instanceof TokenNode) {
        // "- boolx( ... )" or "- BIT-NOT bit-set( 1 )", continue with the operand to check the arguments
        first = children[index];
        children.splice(0, index + 1);
      }
    }

    const bitNots = this.bitNotsOfTokenOperand(first, children);
    if (bitNots > 0) {
      // "BIT-NOT bit-set( 1 )", BIT-NOT of the xstring the function returns is an xstring
      children.splice(0, bitNots * 3 - 1);
      first = children.shift();
      if (this.isConstructor(first)) {
        // "BIT-NOT CONV xstring( foo )", the type of # is not derived from the target
        targetType = undefined;
      }
    }

    if (first instanceof TokenNode) {
      const token = first.getFirstToken();
      const tok = token.getStr().toUpperCase();
      switch (tok) {
        case "-":
        case "+":
          signed = true;
          break;
        case "(":
          break;
        case "BIT":
          if (children[1]?.concatTokens().toUpperCase() === "SET") {
            called = this.runBuiltinCall("BIT-SET", token, children, input);
            first = children.shift();
          }
          break;
        case "BOOLX":
          called = this.runBuiltinCall(tok, token, children, input);
          first = children.shift();
          break;
        case "BOOLC":
          called = this.runBuiltinCall(tok, token, children, input);
          first = children.shift();
          break;
        case "XSDBOOL":
          this.runBuiltinCall(tok, token, children, input);
          called = new CharacterType(1, {qualifiedName: "ABAP_BOOL", ddicName: "ABAP_BOOL"});
          first = children.shift();
          break;
        case "REDUCE":
        {
          const foundType = this.determineType(node, input, targetType);
          const bodyType = ReduceBody.runSyntax(node.findDirectExpression(Expressions.ReduceBody), input, foundType);
          if (foundType === undefined || foundType.isGeneric()) {
            this.addIfInferred(node, input, bodyType);
          } else {
            this.addIfInferred(node, input, foundType);
          }
          constructed = {type: foundType ? foundType : bodyType};
          break;
        }
        case "SWITCH":
        {
          // an operand of a calculation, "SWITCH #( ... ) + 1", gives # no type
          const foundType = this.determineType(node, input, this.isOperated(children) ? undefined : targetType);
          if (this.reportCalculatedFirstResult(node, foundType, input)) {
            return VoidType.get(CheckSyntaxKey);
          }
          const bodyType = SwitchBody.runSyntax(node.findDirectExpression(Expressions.SwitchBody), input, foundType);
          if (foundType === undefined || foundType.isGeneric()) {
            this.addIfInferred(node, input, bodyType);
          } else {
            this.addIfInferred(node, input, foundType);
          }
          constructed = {type: foundType ? foundType : bodyType};
          break;
        }
        case "COND":
        {
          // an operand of a calculation, "COND #( ... ) + 1", gives # no type
          const foundType = this.determineType(node, input, this.isOperated(children) ? undefined : targetType);
          if (this.reportCalculatedFirstResult(node, foundType, input)) {
            return VoidType.get(CheckSyntaxKey);
          }
          const bodyType = CondBody.runSyntax(node.findDirectExpression(Expressions.CondBody), input, foundType);
          if (foundType === undefined || foundType.isGeneric()) {
            this.addIfInferred(node, input, bodyType);
          } else {
            this.addIfInferred(node, input, foundType);
          }
          constructed = {type: foundType ? foundType : bodyType};
          break;
        }
        case "CONV":
        {
          const foundType = this.determineType(node, input, targetType);
          const bodyType = ConvBody.runSyntax(node.findDirectExpression(Expressions.ConvBody)!, input, foundType);
          const inferred = node.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens();
          if (TypeUtils.isReference(foundType) && (inferred !== "#" || input.actualParameter !== node)) {
            const message = "CONV: The target type cannot be a reference";
            input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
            return VoidType.get(CheckSyntaxKey);
          } else if (new TypeUtils(input.scope).isConvable(bodyType, foundType) === false) {
            const message = `CONV: Types not compatible, ${bodyType?.constructor.name}, ${foundType?.constructor.name}`;
            input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
            return VoidType.get(CheckSyntaxKey);
          } else if (foundType?.isGeneric() && inferred !== "#") {
            const message = "Cannot CONV to generic type";
            input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
            return VoidType.get(CheckSyntaxKey);
          }
          if (foundType?.isGeneric() && bodyType !== undefined) {
            const derived = this.inferGenericConv(node, foundType, bodyType, input) || bodyType;
            this.addIfInferred(node, input, derived);
            constructed = {type: derived};
            break;
          }
          this.addIfInferred(node, input, foundType);
          constructed = {type: foundType};
          break;
        }
        case "REF":
        {
          const typeName = node.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() ?? "#";
          const named = typeName !== "#";
          let foundType = this.determineType(node, input, targetType);
          checkParenthesizedOperand(node.findDirectExpression(Expressions.Source), input);
          const sources = node.findDirectExpressions(Expressions.Source);
          if (TableExpression.checkOffsetInChain(input, sources[0], "REF")) {
            return VoidType.get(CheckSyntaxKey);
          }
          if (NewObject.reportWithoutTarget(sources[0], undefined, input)) {
            return VoidType.get(CheckSyntaxKey);
          }
          const s = Source.runSyntax(sources[0], input);
          // neither the target nor the operand gives a complete type, "DATA(ref) = REF #( <generic>[ 1 ] DEFAULT foo )"
          const open = named === false && s?.isGeneric() === true && (foundType === undefined || foundType.isGeneric())
            ? new DataReference(s instanceof AnyType ? new DataType() : s) : undefined;

          if (named === true && foundType !== undefined) {
            if (foundType instanceof VoidType && foundType.getVoided() === CheckSyntaxKey) {
              // the type is already reported
              Source.runSyntax(sources[1], input, foundType);
              return foundType;
            } else if (this.isGenericForRef(foundType)) {
              Source.runSyntax(sources[1], input, VoidType.get(CheckSyntaxKey));
              const message = `A value of the generic type "${typeName.toUpperCase()}" cannot be constructed`;
              input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
              return VoidType.get(CheckSyntaxKey);
            }
            // "REF type( dobj )" is a reference to the type, whatever the operand position expects
            foundType = new DataReference(foundType);
          } else if (foundType && foundType.isGeneric() && s) {
            foundType = new DataReference(s);
          } else if (foundType === undefined && s) {
            if (s instanceof AnyType) {
              foundType = new DataReference(VoidType.get("REF-ANY"));
            } else if (s.isGeneric()) {
              // eg. a generic parameter TYPE ANY TABLE, the result is REF TO data
              foundType = new DataReference(new DataType());
            } else {
              foundType = new DataReference(s);
            }
          }

          // the operand behind DEFAULT is a reference, # in it is the type of the result, "REF #( itab[ 1 ] DEFAULT NEW #( ) )"
          Source.runSyntax(sources[1], input, open ?? this.referenceOrVoid(foundType));

          // "REF #( dobj )" takes the type of the operand position, a reference to the operand must fit it,
          // as it must fit the type of "REF type( dobj )"
          if (s !== undefined
              && foundType instanceof DataReference
              && sources[0] !== undefined
              && hasGenericLengthFieldSymbol(sources[0], input) === false
              && checkRefOperandTyping(sources[0], new DataReference(s), foundType, typeName, input)) {
            return VoidType.get(CheckSyntaxKey);
          }

          this.addIfInferred(node, input, foundType);
          constructed = {type: foundType};
          break;
        }
        case "FILTER":
        {
          const foundType = this.determineType(node, input, targetType);
          const bodyType = FilterBody.runSyntax(node.findDirectExpression(Expressions.FilterBody), input, foundType);
          if (foundType === undefined || foundType.isGeneric()) {
            this.addIfInferred(node, input, bodyType);
          } else {
            this.addIfInferred(node, input, foundType);
          }

          constructed = {type: foundType && !(foundType instanceof UnknownType) ? foundType : bodyType};
          break;
        }
        case "CORRESPONDING":
        {
          const foundType = this.determineType(node, input, targetType);
          // generic table types are allowed as the target, eg. "TYPE table"
          if (foundType?.isGeneric() === true
              && !(foundType instanceof DataType)
              && !(foundType instanceof TableType)
              && node.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() === "#"
              && !releaseAtLeast(input.scope.getRelease(), Release.v756)
              && input.scope.getLanguageVersion() !== LanguageVersion.Cloud
              && !input.scope.getOpenABAP()) {
            const message = "CORRESPONDING #, the type of the target is generic";
            input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
            return VoidType.get(CheckSyntaxKey);
          }
          CorrespondingBody.runSyntax(node.findDirectExpression(Expressions.CorrespondingBody), input, foundType);
          this.addIfInferred(node, input, foundType);
          constructed = {type: foundType};
          break;
        }
        case "EXACT":
        {
          const foundType = this.determineType(node, input, targetType);
          const letNode = node.findDirectExpression(Expressions.Let);
          const scoped = letNode ? Let.runSyntax(letNode, input) : false;
          const argument = node.findDirectExpression(Expressions.Source);
          checkParenthesizedOperand(argument, input);
          const checkExact = prepareExact(node, argument, input);
          const argumentType = NewObject.reportWithoutTarget(argument, foundType, input)
            ? VoidType.get(CheckSyntaxKey) : Source.runSyntax(argument, input, foundType);
          if (scoped === true) {
            input.scope.pop(node.getLastToken().getEnd());
          }
          if (checkExact(argumentType, foundType)) {
            return VoidType.get(CheckSyntaxKey);
          }
          // without a target type, "EXACT #( foo )" takes the type of its argument
          const exactType = foundType ? foundType : argumentType;
          this.addIfInferred(node, input, exactType);
          constructed = {type: exactType};
          break;
        }
        case "VALUE":
        {
          const foundType = this.determineType(node, input, targetType);
          const inferred = node.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens();
          if (inferred !== "#" && this.isTableTypeWithoutKey(foundType)) {
            const message = `A value of the generic type "${inferred?.toUpperCase()}" cannot be constructed`;
            input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
            return VoidType.get(CheckSyntaxKey);
          }
          const bodyType = ValueBody.runSyntax(node.findDirectExpression(Expressions.ValueBody), input, foundType);
          if (foundType === undefined || foundType.isGeneric()) {
            this.addIfInferred(node, input, bodyType);
          } else {
            this.addIfInferred(node, input, foundType);
          }
          constructed = {type: foundType ? foundType : bodyType};
          break;
        }
        default:
          return new UnknownType("todo, Source type " + tok);
      }
    } else if (first === undefined || !(first instanceof ExpressionNode)) {
      return undefined;
    }

    if (constructed !== undefined) {
      if (signed === true && this.reportNonNumericConstructor(constructed.type, node, first, input)) {
        return VoidType.get(CheckSyntaxKey);
      } else if (bitNots > 0 && bitArithmetic === false
          && (this.reportUnderivableBitNot(node, first, input) || this.reportNonByteLike(constructed.type, node, input))) {
        return VoidType.get(CheckSyntaxKey);
      }
      const operator = children.findIndex(c => c.get() instanceof Expressions.ArithOperator
        || (c instanceof TokenNode && (c.getFirstToken().getStr() === "&&" || c.getFirstToken().getStr() === "&")));
      if (operator === -1) {
        return signed === true ? this.signedType(constructed.type) : constructed.type;
      }
      // the constructor expression is the first operand, go on with the operator
      called = constructed.type;
      first = children[operator];
      children.splice(0, operator + 1);
    }

    let context: AbstractType | undefined = called !== undefined ? called : new UnknownType("todo, Source type");

    const type: ReferenceType[] = [];
    if (readReference) {
      type.push(ReferenceType.DataReadReference);
    }
    if (writeReference) {
      type.push(ReferenceType.DataWriteReference);
    }

    // the first operand is behind BIT-NOT, and not checked yet
    let negated = bitArithmetic === false && this.startsWithBitNot(node);
    let hexExpected = false;
    let hexNext = false;
    // an arithmetic operator has been seen, so the operands that follow
    // determine a calculation type rather than simply replacing the context
    let arithmetic = false;
    // a bit operator has been seen: the operands stay byte-like, they are not calculated
    let bit = false;
    // the expressions of the operand in front of the next arithmetic operator
    let operand: ExpressionNode[] = [];
    // "&&" has been seen, its right operand is the following Source
    let concatenated = false;
    while (children.length >= 0) {
      if (first instanceof TokenNode && first.getFirstToken().getStr() === "&&") {
        // the left operand is the start of the source, "a && b && c" is parsed as "a && ( b && c )"
        if (this.reportNonCharacterConcatOperand(context, node.getFirstChild(), input)) {
          return VoidType.get(CheckSyntaxKey);
        }
        concatenated = true;
      }
      if (negated === true && (concatenated === true || first?.get() instanceof Expressions.ArithOperator)) {
        negated = false;
        if (this.reportNonByteLike(context, node, input)) {
          return VoidType.get(CheckSyntaxKey);
        }
      }

      const dynamicName = this.dynamicNameBehind(first, children);
      if (first !== undefined && dynamicName !== undefined) {
        if (context instanceof DataReference && this.isNewObjectDereference(node, first)) {
          const message = "NEW cannot be dereferenced directly";
          input.issues.push(syntaxIssue(input, first.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
        context = dynamicComponentType(context, first, dynamicName, input);
        // the parentheses and the name
        children.splice(0, 3);
      } else if (first instanceof ExpressionNode) {
        const get = first.get();
        if (!(get instanceof Expressions.ArithOperator) && !(get instanceof Expressions.Source && arithmetic === true)) {
          operand.push(first);
        }
        if (get instanceof Expressions.MethodCallChain) {
          const predicate = this.predicateCall(node, first, input);
          if (predicate !== undefined) {
            const message = `Predicate function "${predicate}" can only be used in a logical expression`;
            input.issues.push(syntaxIssue(input, first.getFirstToken(), message));
            // the arguments are still checked, for their own errors and references
            MethodCallChain.runSyntax(first, input, targetType);
            return VoidType.get(CheckSyntaxKey);
          }
          checkFunctionalCallParameters(first, input);
          const found = MethodCallChain.runSyntax(first, input, targetType);
          context = arithmetic === true ? this.infer(context, found, bit === false) : found;
          if (context === undefined) {
            const message = "Method has no RETURNING value";
            input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
            return VoidType.get(CheckSyntaxKey);
          }
        } else if (get instanceof Expressions.Cast) {
          const found = Cast.runSyntax(first, input, targetType);
          context = arithmetic === true ? this.infer(context, found, bit === false) : found;
        } else if (get instanceof Expressions.FieldChain) {
          const found = FieldChain.runSyntax(first, input, type, allowGenericDeference);
          context = arithmetic === true ? this.infer(context, found, bit === false) : found;
        } else if (get instanceof Expressions.StringTemplate) {
          const found = StringTemplate.runSyntax(first, input);
          context = arithmetic === true ? this.infer(context, found, bit === false) : found;
        } else if (get instanceof Expressions.Source) {
          // "( VALUE #( ) )", an operand in parentheses that is the whole source takes the target type
          const found = Source.runSyntax(first, input, this.isParenthesizedOnly(node) ? targetType : undefined);
          if (arithmetic === true && this.reportNonNumericOperand(found, first, input)) {
            return VoidType.get(CheckSyntaxKey);
          } else if (concatenated === true && this.reportNonCharacterConcatOperand(found, first, input)) {
            return VoidType.get(CheckSyntaxKey);
          }
          context = this.infer(context, found, arithmetic && bit === false);
          if (arithmetic === true && bit === false && bitArithmetic === false && checkNextCalculationOperand(first, input)) {
            context = VoidType.get(CheckSyntaxKey);
          }
        } else if (get instanceof Expressions.Constant) {
          const concatenated = first.findDirectExpression(Expressions.ConcatenatedConstant);
          if (concatenated) {
            Constant.checkConcatenatedLength(concatenated, input);
          }
          const found = Constant.runSyntax(first, input);
          context = this.infer(context, found, arithmetic && bit === false);
        } else if (get instanceof Expressions.Dereference) {
          if (this.isNewObjectDereference(node, first)) {
            const message = "NEW cannot be dereferenced directly";
            input.issues.push(syntaxIssue(input, first.getFirstToken(), message));
            return VoidType.get(CheckSyntaxKey);
          }
          context = Dereference.runSyntax(first, context, input);
        } else if (get instanceof Expressions.ComponentChain) {
          context = this.isBehindDereference(node, first)
            ? AttributeChain.runComponents(context, first, input, type)
            : ComponentChain.runSyntax(context, first, input);
        } else if (get instanceof Expressions.TableBody) {
          context = AttributeChain.runTableBody(context, first, input);
        } else if (get instanceof Expressions.FieldOffset || get instanceof Expressions.FieldLength) {
          context = offsetLengthType(context, first, node.getChildren(), input);
        } else if (get instanceof Expressions.ArithOperator) {
          const operator = first.concatTokens().toUpperCase();
          if (!operator.startsWith("BIT-") && this.reportNonNumericOperand(context, operand, input)) {
            return VoidType.get(CheckSyntaxKey);
          }
          if (!operator.startsWith("BIT-") && bitArithmetic === false && checkFirstCalculationOperand(node, input)) {
            // the operands that follow are still checked, for their own errors and references
            context = VoidType.get(CheckSyntaxKey);
          }
          if (arithmetic === false) {
            recordOperandType(node, context);
          }
          operand = [];
          arithmetic = true;
          if (operator.startsWith("BIT-")) {
            bit = true;
          }
          if (operator === "**") {
            // f, unless a decimal floating point operand is involved: "d16 ** i" is decfloat16
            context = this.calculationType(context, new FloatType()) ?? new FloatType();
          }
          if (operator === "BIT-OR" || operator === "BIT-AND" || operator === "BIT-XOR") {
            hexExpected = true;
            hexNext = true;
          }
        } else if (get instanceof Expressions.AttributeChain) {
          if (this.reportAttributeArrow(context, node, first, input)) {
            return VoidType.get(CheckSyntaxKey);
          }
          context = AttributeChain.runSyntax(context, first, input, type);
        }
      }

      if (hexExpected === true && bitArithmetic === false) {
        if (!(context instanceof VoidType)
            && !(context instanceof XStringType)
            && !(context instanceof HexType)
            && !(context instanceof XGenericType)
            && !(context instanceof XSequenceType)
            && !(context instanceof UnknownType)) {
          const message = "Operator only valid for XSTRING or HEX";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
        if (hexNext === false) {
          hexExpected = false;
        }
        hexNext = false;
      }

      first = children.shift();
      if (first === undefined) {
        break;
      }
    }

    if (arithmetic === false) {
      recordOperandType(node, context);
    }

    if (bitArithmetic === true) {
      return VoidType.get(CheckSyntaxKey);
    }

    if (negated === true && this.reportNonByteLike(context, node, input)) {
      return VoidType.get(CheckSyntaxKey);
    }

    if (constructed !== undefined && constructed.type === undefined) {
      // nothing can be derived from a constructor expression of unknown type, eg. "DATA(foo) = VALUE #( ) + 1."
      return undefined;
    }

    if (node.findDirectTokenByText("&&")) {
      return StringType.get();
    }

    if (signed === true && arithmetic === false) {
      if (this.reportNonNumericOperand(context, operand, input) || checkFirstCalculationOperand(node, input)) {
        return VoidType.get(CheckSyntaxKey);
      }
      return this.signedType(context);
    }

    return context;
  }

  /** the constructor expression is followed by an operator, "COND #( ... ) + 1" */
  private static isOperated(children: (ExpressionNode | TokenNode)[]): boolean {
    return children.some(c => c.get() instanceof Expressions.ArithOperator
      || (c instanceof TokenNode && ["&&", "&"].includes(c.getFirstToken().getStr())));
  }

  // without a type from the context, COND # and SWITCH # take the type of their first result, which an arithmetic
  // expression, "x + 1", "- x" or "( x )", and a numeric built-in function, "strlen( s )", do not give,
  // a bit expression, "x BIT-OR y", does
  private static reportCalculatedFirstResult(node: ExpressionNode, foundType: AbstractType | undefined, input: SyntaxInput): boolean {
    if (node.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() !== "#"
        || (foundType !== undefined && foundType.isGeneric() === false)) {
      return false;
    }
    const body = node.findDirectExpression(Expressions.CondBody) ?? node.findDirectExpression(Expressions.SwitchBody);
    let result = body?.findExpressionAfterToken("THEN");
    if (result?.get() instanceof Expressions.Let) {
      const children = body!.getChildren();
      result = children[children.indexOf(result) + 1] as ExpressionNode | undefined;
    }
    if (!(result instanceof ExpressionNode) || !(result.get() instanceof Expressions.Source)) {
      return false;
    }
    const first = result.getFirstChild();
    const call = BuiltInCall.fromSource(result, input);
    const calculated = result.findDirectExpressions(Expressions.ArithOperator)
      .some(o => o.concatTokens().toUpperCase().startsWith("BIT-") === false)
      || this.isSign(first)
      || (first instanceof TokenNode && first.getFirstToken().getStr() === "(")
      || (call !== undefined && BuiltInCall.isNumeric(call));
    if (calculated === false) {
      return false;
    }
    const keyword = node.getFirstToken().getStr().toUpperCase();
    const message = `No type can be derived for "${keyword} #", its first result is calculated`;
    input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    return true;
  }

  /** "( foo )", the source is a single operand in parentheses, without sign or operator */
  private static isParenthesizedOnly(node: ExpressionNode): boolean {
    const children = node.getChildren();
    return children.length === 3
      && children[0] instanceof TokenNode && children[0].getFirstToken().getStr() === "("
      && children[1].get() instanceof Expressions.Source
      && children[2] instanceof TokenNode && children[2].getFirstToken().getStr() === ")";
  }

  private static isSign(node: ExpressionNode | TokenNode | undefined): boolean {
    return node instanceof TokenNode && ["-", "+"].includes(node.getFirstToken().getStr());
  }

  // boolc( ) and xsdbool( ) are parsed as part of the source
  private static isBooleanFunction(node: ExpressionNode | TokenNode | undefined): boolean {
    return node instanceof TokenNode && ["BOOLC", "XSDBOOL"].includes(node.getFirstToken().getStr().toUpperCase());
  }

  // the keyword of a constructor expression that is parsed as part of the source
  private static isConstructor(node: ExpressionNode | TokenNode | undefined): boolean {
    return node instanceof TokenNode && constructors.has(node.getFirstToken().getStr().toUpperCase());
  }

  /** the type of an operand with a leading sign, "- foo", which is a calculation */
  private static signedType(type: AbstractType | undefined): AbstractType | undefined {
    if (type !== undefined && this.isCharacterLike(type)) {
      return new PackedType(8, 0);
    } else if (type instanceof DateType || type instanceof TimeType
        || type instanceof HexType || type instanceof XStringType) {
      // the operand counts as a number of type i, "- d" is a number of days
      return IntegerType.get();
    }
    return type;
  }

  // "- CONV utclong( foo )" or "- REF #( foo )", returns true if reported
  private static reportNonNumericConstructor(type: AbstractType | undefined, node: ExpressionNode,
                                             keyword: ExpressionNode | TokenNode | undefined, input: SyntaxInput): boolean {
    const typeName = node.findDirectExpression(Expressions.TypeNameOrInfer);
    if (keyword === undefined || typeName === undefined) {
      return false;
    }
    const name = `${keyword.concatTokens()} ${removeEscape(typeName.concatTokens())}( )`;
    return this.reportNonNumeric(type, name, keyword.getFirstToken(), input);
  }

  /** an operand of "&&" is converted to a character-like value, which is not possible for a structure, also not
   * for a flat one with only character-like components, "chars && c", for an internal table, or for a data or object
   * reference; a dereferenced "ref->* && c" is fine. Returns true if reported */
  private static reportNonCharacterConcatOperand(type: AbstractType | undefined,
                                                 operand: ExpressionNode | TokenNode | undefined,
                                                 input: SyntaxInput): boolean {
    if (operand === undefined) {
      return false;
    }
    let kind: string;
    if (type instanceof StructureType) {
      kind = "A structure";
    } else if (type instanceof TableType && type.isWithHeader() === false) {
      kind = "An internal table";
    } else if (TypeUtils.isReference(type)) {
      kind = "A reference";
    } else {
      return false;
    }
    const message = kind + " cannot be an operand of \"&&\"";
    input.issues.push(syntaxIssue(input, operand.getFirstToken(), message));
    return true;
  }

  /** an operand of an arithmetic calculation is converted into a number, which is not possible for a
   * data or object reference, "foo - 1", or for a time stamp of type utclong; a dereferenced "foo->* - 1"
   * is fine. Returns true if reported */
  public static reportNonNumericOperand(type: AbstractType | undefined, operand: ExpressionNode | ExpressionNode[],
                                        input: SyntaxInput): boolean {
    const nodes = Array.isArray(operand) ? operand : [operand];
    if (nodes.length === 0) {
      return false;
    }
    return this.reportNonNumeric(type, nodes.map(n => n.concatTokens()).join(""), nodes[0].getFirstToken(), input);
  }

////////////////////////////////

  private static reportNonNumeric(type: AbstractType | undefined, name: string, token: AbstractToken, input: SyntaxInput): boolean {
    const timeStamp = type instanceof UTCLongType;
    if (TypeUtils.isReference(type) === false && timeStamp === false) {
      return false;
    }
    const kind = timeStamp ? "a time stamp of type utclong" : "a reference";
    const message = `"${name}" is ${kind}, it cannot be used in a calculation`;
    input.issues.push(syntaxIssue(input, token, message));
    return true;
  }

  private static startsWithBitNot(node: ExpressionNode): boolean {
    const children = node.getChildren();
    return children[0] instanceof TokenNode
      && children[0].concatTokens().toUpperCase() === "BIT"
      && children[2]?.concatTokens().toUpperCase() === "NOT";
  }

  // the operand of BIT-NOT is not converted, it is of type x or xstring. Returns true if reported
  private static reportNonByteLike(type: AbstractType | undefined, node: ExpressionNode, input: SyntaxInput): boolean {
    if (new TypeUtils(input.scope).isByteLikeOperand(type)) {
      return false;
    }
    const message = "BIT-NOT only valid for XSTRING or HEX";
    input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    return true;
  }

  // "BIT-NOT CONV #( foo )", the operand of BIT-NOT gives # no type, while COND, SWITCH, REDUCE and EXACT take the
  // type of their own operands. Returns true if reported
  private static reportUnderivableBitNot(node: ExpressionNode, keyword: ExpressionNode | TokenNode | undefined,
                                         input: SyntaxInput): boolean {
    const name = keyword?.concatTokens().toUpperCase();
    if (name === undefined
        || ["CONV", "VALUE", "CORRESPONDING"].includes(name) === false
        || node.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() !== "#") {
      return false;
    }
    const message = `No type can be derived for "${name} #" as the operand of BIT-NOT`;
    input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    return true;
  }

  // "BIT-NOT" is lexed as the three tokens "BIT", "-" and "NOT", it can be repeated. Returns the number of BIT-NOT
  // in front of a bit-set( ), boolx( ), boolc( ) or xsdbool( ) call or a constructor expression, 0 if there is none or
  // none of these follows
  private static bitNotsOfTokenOperand(first: ExpressionNode | TokenNode | undefined,
                                       children: (ExpressionNode | TokenNode)[]): number {
    if (!(first instanceof TokenNode)) {
      return 0;
    }
    const nodes = [first, ...children];
    const text = (index: number) => nodes[index]?.concatTokens().toUpperCase();
    let count = 0;
    while (text(count * 3) === "BIT" && text(count * 3 + 2) === "NOT") {
      count++;
    }
    const call = count * 3;
    if (count > 0 && (this.isConstructor(nodes[call]) || this.isBooleanFunction(nodes[call])
        || text(call) === "BOOLX" || (text(call) === "BIT" && text(call + 2) === "SET"))) {
      return count;
    }
    return 0;
  }

  // checks the arguments of a built-in function call parsed as part of the source, bit-set( ) or boolx( ),
  // removes the call from the children and returns its type
  private static runBuiltinCall(name: string, token: AbstractToken, children: (ExpressionNode | TokenNode)[],
                                input: SyntaxInput): AbstractType | undefined {
    const method = BuiltIn.searchBuiltin(name);
    input.scope.addReference(token, method, ReferenceType.BuiltinMethodReference, input.filename);
    // the numeric parameter, val of bit-set( ) or bit of boolx( )
    const parameter = method?.getParameters().getImporting().find(p => p.getType() instanceof IntegerType);
    while (children.length > 0) {
      const child = children.shift()!;
      if (child instanceof ExpressionNode && child.get() instanceof Expressions.Cond) {
        Cond.runSyntax(child, input, children[0]?.concatTokens() !== ")");
      } else if (child instanceof ExpressionNode && child.get() instanceof Expressions.Source) {
        Source.runSyntax(child, input, IntegerType.get());
        if (method instanceof BuiltInMethod) {
          checkBuiltinNumericArgument(child, parameter?.getName(), parameter?.getType(), method, input);
        }
      } else if (child instanceof TokenNode && child.getFirstToken().getStr() === ")") {
        break;
      }
    }
    return method?.getParameters().getReturning()?.getType();
  }

  private static infer(context: AbstractType | undefined, found: AbstractType | undefined, arithmetic = false) {
    if (arithmetic === true) {
      const calculation = this.calculationType(context, found);
      if (calculation !== undefined) {
        return calculation;
      }
    }
    if (context instanceof FloatType && found instanceof IntegerType) {
      return context;
    } else if (context instanceof IntegerType && found instanceof HexType) {
      return context;
    } else if ((context instanceof IntegerType || context instanceof FloatType) && found?.isGeneric()) {
      return context;
    } else {
      return found;
    }
  }

  /** The calculation type of an arithmetic expression is the most general of the
   * operand types. An operand of type c, n or string counts as p and never becomes the
   * result: "lv_i * '2'" is p, "lv_f * '0.25'" is a float. Date and time operands count
   * as numbers of days and seconds, type i: "lv_end - lv_start" is a number of days,
   * not a date. Returns undefined when neither operand is numeric or character-like,
   * leaving the decision to the caller. */
  private static calculationType(left: AbstractType | undefined, right: AbstractType | undefined) {
    if (left === undefined || right === undefined) {
      return undefined;
    } else if (left instanceof VoidType || left instanceof UnknownType) {
      // not knowing an operand means not knowing the result
      return left;
    } else if (right instanceof VoidType || right instanceof UnknownType) {
      return right;
    }

    left = this.integerOperand(left);
    right = this.integerOperand(right);
    left = this.builtinFloat(left);
    right = this.builtinFloat(right);

    const leftRank = this.numericRank(left);
    const rightRank = this.numericRank(right);
    if ((this.isCharacterLike(left) && this.isElementaryOperand(right))
        || (this.isCharacterLike(right) && this.isElementaryOperand(left))) {
      if (leftRank !== undefined && leftRank >= 3 && leftRank >= (rightRank || 0)) {
        return left;
      } else if (rightRank !== undefined && rightRank >= 3) {
        return right;
      }
      return new PackedType(8, 0);
    }

    if (leftRank === undefined && rightRank === undefined) {
      return undefined;
    }

    if (rightRank === undefined) {
      return left;
    } else if (leftRank === undefined) {
      return right;
    }
    return leftRank >= rightRank ? left : right;
  }

  /** Date, time and byte-like operands count as numbers of type i, and so do b and s: the calculation is in i,
   * "b + b" is an i */
  private static integerOperand(type: AbstractType): AbstractType {
    if (type instanceof DateType || type instanceof TimeType || type instanceof HexType || type instanceof XStringType
        || (type instanceof IntegerType && type.getBytes() !== 4)) {
      return IntegerType.get();
    }
    return type;
  }

  /** the calculation type of the arguments of a numeric function, "nmax( val1 = i val2 = p )",
   * undefined if it cannot be derived from one of them */
  public static functionCalculationType(types: readonly AbstractType[]): AbstractType | undefined {
    let result: AbstractType | undefined = undefined;
    for (const type of types) {
      const operand = this.argumentCalculationType(type);
      if (operand === undefined) {
        return undefined;
      }
      result = result === undefined ? operand : this.calculationType(result, operand);
    }
    return result;
  }

  // the calculation type of a generic operand, "abs( <any> )", whose type is only known at runtime
  private static readonly runtimeCalculationType = new DecFloat34Type();

  /** true for the type of "abs( <any> )": decfloat34 as a result, but the calculation itself can be in any type */
  public static isRuntimeCalculationType(type: AbstractType | undefined): boolean {
    return type === this.runtimeCalculationType;
  }

  private static argumentCalculationType(type: AbstractType): AbstractType | undefined {
    if (type instanceof VoidType || type instanceof UnknownType) {
      return type;
    } else if (type instanceof FloatingPointType) {
      return this.builtinFloat(type);
    } else if (type instanceof AnyType || type instanceof DataType || type instanceof NumericGenericType) {
      return this.runtimeCalculationType;
    } else if (type instanceof DecFloatType) {
      return new DecFloat34Type();
    } else if (this.isCharacterLike(type) || type instanceof PGenericType) {
      return new PackedType(8, 0);
    } else if (type instanceof IntegerType || type instanceof DateType || type instanceof TimeType
        || type instanceof HexType || type instanceof XStringType) {
      return IntegerType.get();
    }
    return this.numericRank(type) === undefined ? undefined : type;
  }

  private static isCharacterLike(type: AbstractType): boolean {
    return type instanceof CharacterType || type instanceof NumericType || type instanceof StringType;
  }

  private static isElementaryOperand(type: AbstractType): boolean {
    return this.numericRank(type) !== undefined || this.isCharacterLike(type)
      || type instanceof HexType || type instanceof XStringType;
  }

  // a dictionary floating point type is calculated like the built-in type it stands for, f, or decfloat34 for
  // the length 34. The decimal floating point types of length 16 cannot be told apart from FLTP, they count as f
  private static builtinFloat(type: AbstractType): AbstractType {
    if (type instanceof FloatingPointType) {
      return type.getLength() === 34 ? new DecFloat34Type() : new FloatType();
    }
    return type;
  }

  private static numericRank(type: AbstractType): number | undefined {
    if (type instanceof DecFloat34Type) {
      return 6;
    } else if (type instanceof DecFloat16Type) {
      return 5;
    } else if (type instanceof FloatType) {
      return 4;
    } else if (type instanceof PackedType) {
      return 3;
    } else if (type instanceof Integer8Type) {
      return 2;
    } else if (type instanceof IntegerType) {
      return 1;
    }
    return undefined;
  }

  public static addIfInferred(
    node: ExpressionNode,
    input: SyntaxInput,
    inferredType: AbstractType | undefined): void {

    const basic = new BasicTypes(input);
    const typeExpression = node.findDirectExpression(Expressions.TypeNameOrInfer);
    const typeToken = typeExpression?.getFirstToken();

    if (inferredType && typeToken) {
      const found = basic.lookupQualifiedName(inferredType.getQualifiedName());
      if (found) {
        const tid = new TypedIdentifier(typeToken, input.filename, inferredType);
        input.scope.addReference(typeToken, tid, ReferenceType.InferredType, input.filename, {foundQualified: true});
      } else if (inferredType instanceof ObjectReferenceType) {
        const def = input.scope.findObjectDefinition(inferredType.getQualifiedName());
        const tid = new TypedIdentifier(typeToken, input.filename, inferredType);
        if (def) {
          input.scope.addReference(typeToken, tid, ReferenceType.InferredType, input.filename, {foundQualified: true});
        } else {
          input.scope.addReference(typeToken, tid, ReferenceType.InferredType, input.filename, {foundQualified: false});
        }
      } else {
        const tid = new TypedIdentifier(typeToken, input.filename, inferredType);
        input.scope.addReference(typeToken, tid, ReferenceType.InferredType, input.filename, {foundQualified: false});
      }
    }

  }

  /** CONV #( ) at a generic operand position, the type ABAP derives for the # */
  private static inferGenericConv(node: ExpressionNode, foundType: AbstractType, bodyType: AbstractType,
                                  input: SyntaxInput): AbstractType | undefined {
    if (foundType instanceof CLikeType || foundType instanceof CSequenceType) {
      return input.scope.getDDIC().lookupBuiltinType("STRING");
    } else if (foundType instanceof XSequenceType) {
      return input.scope.getDDIC().lookupBuiltinType("XSTRING");
    } else if (foundType instanceof NumericGenericType || foundType instanceof DecFloatType) {
      return input.scope.getDDIC().lookupBuiltinType("DECFLOAT34", undefined, undefined, "DECFLOAT34");
    } else if (foundType instanceof PGenericType) {
      return this.inferPackedConv(node, bodyType, input);
    }
    return undefined;
  }

  /** CONV #( ) for a parameter of the generic type p. A packed operand keeps its type, every other operand that can be
   * converted to a number gives a packed number without decimals, its length depends on the type of the operand.
   * Undefined if the operand cannot be converted, like a bit expression or a structure that is not character-like */
  private static inferPackedConv(node: ExpressionNode, operandType: AbstractType, input: SyntaxInput): AbstractType | undefined {
    const source = node.findDirectExpression(Expressions.ConvBody)?.findDirectExpression(Expressions.Source);
    const operand = TypeUtils.withoutHeader(operandType);
    if (operand instanceof PackedType || operand instanceof VoidType || operand instanceof UnknownType) {
      return operand;
    } else if (operand instanceof EnumType
        || operand instanceof UTCLongType
        || new TypeUtils(input.scope).isElementaryForCompare(operand) === false
        || (source !== undefined && calculationOf(source, input).bit)) {
      return undefined;
    }
    const long = operand instanceof DecFloat16Type
      || operand instanceof DecFloat34Type
      || operand instanceof FloatType
      || operand instanceof FloatingPointType
      || operand instanceof StringType
      || ((operand instanceof CharacterType || operand instanceof NumericType) && operand.getLength() > 15);
    return new PackedType(long ? 16 : 8, 0);
  }

  /** "TYPES ty TYPE [STANDARD] TABLE OF row." without any key is generic with respect to the
   * primary key, the same shape for DATA gets the standard key, so this is only checked where
   * the type is given by name */
  private static isTableTypeWithoutKey(type: AbstractType | undefined): boolean {
    if (!(type instanceof TableType) || type.getDDICName() !== undefined) {
      return false;
    }
    const options = type.getOptions();
    return options.keyType === TableKeyType.user
      && options.primaryKey?.type === TableAccessType.standard
      && options.primaryKey.keyFields.length === 0
      && (options.secondary === undefined || options.secondary.length === 0);
  }

  /** a type that a data reference can have, undefined if the target does not fit, "int = REF #( dobj )" */
  private static referenceOrVoid(type: AbstractType | undefined): AbstractType | undefined {
    return type instanceof DataReference || type instanceof VoidType || type instanceof UnknownType ? type : undefined;
  }

  /** "REF type( dobj )" takes a complete type or "data". The definition of a dictionary table type might lack its key,
   * so such a type is not looked at */
  private static isGenericForRef(type: AbstractType): boolean {
    if (type instanceof DataType) {
      return false;
    } else if (type instanceof TableType) {
      const access = type.getAccessType();
      const keyLess = type.getOptions().keyType === TableKeyType.user && type.getOptions().primaryKey?.keyFields.length === 0;
      return type.getDDICName() === undefined
        && (access === TableAccessType.any || access === TableAccessType.index
          || (access !== undefined && access !== TableAccessType.standard && keyLess)
          || this.isTableTypeWithoutKey(type));
    }
    return type.isGeneric();
  }

  private static determineType(
    node: ExpressionNode,
    input: SyntaxInput,
    targetType: AbstractType | undefined): AbstractType | undefined {

    const basic = new BasicTypes(input);
    const typeExpression = node.findDirectExpression(Expressions.TypeNameOrInfer);
    const typeToken = typeExpression?.getFirstToken();
    const typeName = typeToken && removeEscape(typeToken.getStr());

    if (typeExpression === undefined) {
      throw new AssertError("determineType, child TypeNameOrInfer not found");
    } else if (typeName === "#" && targetType) {
      return targetType;
    }

    if (typeName !== "#" && typeToken) {
      const found = basic.parseType(typeExpression);
      if (found && found instanceof UnknownType) {
        if (input.scope.getDDIC().inErrorNamespace(typeName) === false) {
          input.scope.addReference(typeToken, undefined, ReferenceType.VoidType, input.filename);
          return VoidType.get(typeName);
        } else {
          const tid = new TypedIdentifier(typeToken, input.filename, found);
          input.scope.addReference(typeToken, tid, ReferenceType.TypeReference, input.filename);
          return found;
        }
      } else if (found === undefined) {
        const message = "Type \"" + typeName + "\" not found in scope, VALUE";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      }

      return found;
    }

    return targetType;
  }

  // a predicate function, line_exists( ) or contains( ), is a logical expression and not a value,
  // a system reports it as an unknown method in any operand position other than the argument of boolc( ) or xsdbool( ),
  // which parse as method calls in releases before xsdbool( ) was added, or the bool parameter of boolx( )
  private static predicateCall(source: ExpressionNode, chain: ExpressionNode, input: SyntaxInput): string | undefined {
    if (input.scope.getOpenABAP()) {
      return undefined;
    }
    const call = BuiltInCall.fromChain(chain, input);
    const name = call === undefined ? undefined : BuiltInCall.callName(call);
    const upper = name?.toUpperCase();
    if (upper === "BOOLC" || upper === "XSDBOOL") {
      const argument = BuiltInCall.unnamedArgument(call!);
      if (argument !== undefined) {
        this.logicalArguments.add(argument);
      }
      return undefined;
    } else if (upper === "BOOLX") {
      for (const argument of BuiltInCall.callArguments(call!)) {
        if (argument.name?.toUpperCase() === "BOOL") {
          this.logicalArguments.add(argument.source);
        }
      }
      return undefined;
    }
    return BuiltIn.isPredicate(name) === true && this.logicalArguments.has(source) === false ? name : undefined;
  }

  // "NEW ty( )->*" is a syntax error, also in releases where a method call can be dereferenced
  private static isNewObjectDereference(node: ExpressionNode, deref: ExpressionNode | TokenNode): boolean {
    const children = node.getChildren();
    const before = children[children.indexOf(deref) - 1];
    return before instanceof ExpressionNode
      && before.get() instanceof Expressions.MethodCallChain
      && before.getChildren().length === 1
      && before.getFirstChild()?.get() instanceof Expressions.NewObject;
  }

  // the name in "->(name)" or "-(name)", "operator" is the arrow or the dash, and "next" what follows it, undefined for
  // anything else, eg. "- ( 1 )"
  private static dynamicNameBehind(operator: ExpressionNode | TokenNode | undefined,
                                   next: (ExpressionNode | TokenNode)[]): ExpressionNode | undefined {
    if (!(operator?.get() instanceof InstanceArrow || operator?.get() instanceof Dash)
        || !(next[0]?.get() instanceof ParenLeft)) {
      return undefined;
    }
    return next[1] instanceof ExpressionNode ? next[1] : undefined;
  }

  /** "->*-comp", the dash is in front of the chain */
  private static isBehindDereference(node: ExpressionNode, chain: ExpressionNode): boolean {
    const children = node.getChildren();
    return children[children.indexOf(chain) - 2]?.get() instanceof Expressions.Dereference;
  }

  /** "CAST ty( ref )->comp" and "method( )->comp" are possible for a data reference, "NEW ty( )->comp" is not,
   * and "=>" is not possible behind any of them. Returns true if reported */
  private static reportAttributeArrow(context: AbstractType | undefined, node: ExpressionNode,
                                      chain: ExpressionNode, input: SyntaxInput): boolean {
    const children = node.getChildren();
    const arrow = children[children.indexOf(chain) - 1];
    let message: string;
    if (context instanceof VoidType) {
      return false;
    } else if (arrow.concatTokens() === "=>") {
      message = "\"=>\" is only possible behind the name of a class or interface";
    } else if (context instanceof DataReference && this.isNewObjectDereference(node, arrow)) {
      message = "NEW cannot be dereferenced directly";
    } else {
      return false;
    }
    input.issues.push(syntaxIssue(input, arrow.getFirstToken(), message));
    return true;
  }

}
