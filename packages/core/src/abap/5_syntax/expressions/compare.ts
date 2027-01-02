import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../../nodes";
import {Source} from "./source";
import {InitialOperand} from "../_initial_operand";
import {MethodCallChain} from "./method_call_chain";
import {SourceFieldSymbol} from "./source_field_symbol";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AbstractType} from "../../types/basic/_abstract_type";
import {CGenericType, CharacterType, CLikeType, CSequenceType, DateType, HexType, NGenericType, NumericType,
  StringType, StructureType, TableType, TimeType, UnknownType, UTCLongType, VoidType, XGenericType, XSequenceType,
  XStringType} from "../../types/basic";
import {EnumType} from "../../types/basic/enum_type";
import {TypeUtils} from "../_type_utils";
import {BuiltIn, BuiltinNumericKind} from "../_builtin";
import {BuiltInCall} from "../_builtin_call";
import {checkOperandParentheses, isArithmetic, parenthesized, startsWithParenthesis,
  withoutParentheses} from "../_parenthesized_operand";
import {Release, releaseAtLeast, releaseText} from "../../../version";
import {addInstanceOfReference} from "../_instance_of";
import {checkFunctionalCallParameters} from "./_check_functional_call";
import {ReferenceType} from "../_reference";
import {IdentifierMeta} from "../../types/_typed_identifier";

const COMPARISON_OPERATORS = ["=", "EQ", "<>", "NE", "><", "<", "LT", ">", "GT", "<=", "LE", "=<", ">=", "GE", "=>"];
// the comparison operators for character-like operands
const CHARACTER_OPERATORS = ["CO", "CN", "CA", "NA", "CS", "NS", "CP", "NP"];
// the comparison operators for byte-like operands, and those for bit patterns
const BYTE_OPERATORS = ["BYTE-CO", "BYTE-CN", "BYTE-CA", "BYTE-NA", "BYTE-CS", "BYTE-NS", "O", "Z", "M"];

// their argument is a logical expression, "xsdbool( a = 1 )", which is parsed as a parameter "a" in a method call
const LOGICAL_ARGUMENT_FUNCTIONS = ["BOOLC", "XSDBOOL"];

export class Compare {
  /** @param followed the comparison is followed by something else than AND, OR, ")" or the end of the statement */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, followed = false): void {

    const selectionTable = node.findDirectExpression(Expressions.SelectionTable);
    if (selectionTable !== undefined) {
      this.runSelectionTable(selectionTable, input, followed);
      return;
    }

    const sources = node.findDirectExpressions(Expressions.Source);

    // reported before the operands are checked, which then skip the more general predicate function message
    const initialMessage = this.checkInitialOperand(node, input);
    const predicateMessage = this.checkPredicateOperand(sources, input);
    const operandMessage = initialMessage ?? predicateMessage;
    if (operandMessage !== undefined) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), operandMessage));
    }

    // the operands are always checked, for their own errors and references
    const sourceTypes: (AbstractType | undefined)[] = [];
    for (const t of sources) {
      sourceTypes.push(Source.runSyntax(t, input));
    }

    for (const t of node.findDirectExpressions(Expressions.SourceFieldSymbolChain)) {
      SourceFieldSymbol.runSyntax(t, input);
    }

    for (const t of node.findDirectExpressions(Expressions.MethodCallChain)) {
      const valueFunction = this.valueFunctionName(t, input);
      if (valueFunction !== undefined) {
        const message = `Built-in function "${valueFunction}" is not a predicate function and cannot be a condition by itself`;
        input.issues.push(syntaxIssue(input, t.getFirstToken(), message));
        if (LOGICAL_ARGUMENT_FUNCTIONS.includes(valueFunction.toUpperCase()) === false) {
          MethodCallChain.runSyntax(t, input);
        }
        continue;
      }
      checkFunctionalCallParameters(t, input);
      MethodCallChain.runSyntax(t, input);
      const message = this.predicativeCallMessage(t, input);
      if (message !== undefined) {
        input.issues.push(syntaxIssue(input, t.getFirstToken(), message));
      }
    }

    addInstanceOfReference(node, input);

    if (operandMessage !== undefined) {
      return;
    }

    checkOperandParentheses(sources, input);

    const parenthesesMessage = this.checkCharacterExpressionParentheses(node, sources, input);
    if (parenthesesMessage !== undefined) {
      input.issues.push(syntaxIssue(input, parenthesesMessage.getFirstToken(),
                                    "Parentheses not allowed in an operand compared with a character-like expression"));
      return;
    }

    const functionMessage = this.checkNumericFunctionOperand(node, sources, input);
    if (functionMessage !== undefined) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), functionMessage));
      return;
    }

    const arithmeticMessage = this.checkArithmeticOperands(node, sources, sourceTypes, input);
    if (arithmeticMessage !== undefined) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), arithmeticMessage));
      return;
    }

    const inMessage = this.checkInOperand(node, sources, sourceTypes, input);
    if (inMessage !== undefined) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), inMessage));
      return;
    }

    const typeUtils = new TypeUtils(input.scope);
    const compareOperator = node.findDirectExpression(Expressions.CompareOperator)?.concatTokens().toUpperCase();

    if (this.lacksComparisonType(node, sourceTypes, typeUtils)
        || this.isStructureFieldMismatch(compareOperator, sourceTypes)) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), "Incompatible types for comparison"));
    } else if (compareOperator !== undefined
        && CHARACTER_OPERATORS.includes(compareOperator)
        && sourceTypes.length === 2
        && this.lacksCharacterOperands(sources, sourceTypes, typeUtils, input)) {
      const message = `${compareOperator} operands must be character-like (data type C, N, D, T, or STRING)`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    } else if (compareOperator !== undefined && BYTE_OPERATORS.includes(compareOperator) && sourceTypes.length === 2) {
      const message = this.checkByteOperands(compareOperator, sources, sourceTypes, typeUtils, input);
      if (message !== undefined) {
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      }
    } else if (node.findDirectExpression(Expressions.CompareOperator)
        && typeUtils.isCompareable(sourceTypes[0], sourceTypes[1], sources[0], sources[1]) === false
        && sourceTypes.length === 2) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), "Incompatible types for comparison"));
    }
  }

  // the short form of IN, "s_num" for "num IN s_num", is only possible for the name of a selection table, declared
  // with SELECT-OPTIONS for a data object, without "[]", component or length, and not directly in front of EQUIV,
  // THEN or another addition
  private static runSelectionTable(field: ExpressionNode, input: SyntaxInput, followed: boolean): void {
    const token = field.getFirstToken();
    const name = field.concatTokens();
    // the name of a selection table can contain a dash
    const whole = input.scope.findVariable(name);
    const found = whole ?? input.scope.findVariable(token.getStr());
    if (found === undefined) {
      input.issues.push(syntaxIssue(input, token, `"${token.getStr()}" not found, Compare`));
      return;
    }
    input.scope.addReference(token, found, ReferenceType.DataReadReference, input.filename);

    // from the newest release any data object can stand alone, "IF flag."
    if (releaseAtLeast(input.scope.getRelease(), Release.Newest)
        && found.getMeta().includes(IdentifierMeta.SelectOption) === false) {
      if (whole === undefined) {
        this.checkComponents(field, found.getType(), input);
      }
      return;
    }

    if (whole === undefined || whole.getMeta().includes(IdentifierMeta.SelectOption) === false) {
      const message = `"${name}" is not a condition, `
        + "only a selection table declared with SELECT-OPTIONS FOR a data object can stand alone";
      input.issues.push(syntaxIssue(input, token, message));
    } else if (followed === true) {
      const message = `Selection table "${name}" as a condition can only be followed by AND, OR or a closing parenthesis`;
      input.issues.push(syntaxIssue(input, token, message));
    }
  }

  // the components in "ls_data-flag" must exist, generic, void and unknown types are not checked
  private static checkComponents(field: ExpressionNode, type: AbstractType, input: SyntaxInput): void {
    const tokens = field.getDirectTokens();
    let current: AbstractType | undefined = type;
    for (let i = 1; i + 1 < tokens.length && tokens[i].getStr() === "-"; i += 2) {
      if (current instanceof TableType && current.isWithHeader()) {
        current = current.getRowType();
      }
      if (current instanceof VoidType || current instanceof UnknownType) {
        return;
      }
      const name = tokens[i + 1];
      current = current instanceof StructureType ? current.getComponentByName(name.getStr()) : undefined;
      if (current === undefined) {
        input.issues.push(syntaxIssue(input, name, `Component "${name.getStr()}" not found in structure`));
        return;
      }
    }
  }

  // the right operand of [NOT] IN is an internal table with the line type of a ranges table: four components of any
  // names, a "c LENGTH 1", a "c LENGTH 2" and two of the same type. It is not in parentheses, and a constructor
  // expression with "#" gets no type there. An arithmetic expression on the left needs a numeric LOW, like in a
  // comparison of the two. Generic, void and unknown types are not checked
  private static checkInOperand(node: ExpressionNode, sources: readonly ExpressionNode[],
                                types: readonly (AbstractType | undefined)[], input: SyntaxInput): string | undefined {
    if (node.findDirectTokenByText("IN") === undefined || sources.length !== 2) {
      return undefined;
    }
    const [left, right] = sources;
    if (parenthesized(right) !== undefined) {
      return "The operand of IN cannot be in parentheses";
    }
    const first = right.getFirstChild();
    if (first instanceof TokenNode && right.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() === "#") {
      return `No type can be derived for ${first.getFirstToken().getStr().toUpperCase()} #( ) as the operand of IN`;
    }

    const type = types[1];
    if (type === undefined || type.isGeneric() || type instanceof VoidType || type instanceof UnknownType) {
      return undefined;
    }
    const name = right.concatTokens().toUpperCase();
    if (!(type instanceof TableType)) {
      return `"${name}" is not an internal table, IN expects a ranges table`;
    }
    const row = type.getRowType();
    if (row.isGeneric() || row.containsVoid() || row.containsUnknown()) {
      return undefined;
    }
    const components = row instanceof StructureType ? row.getComponents().map(c => c.type) : [];
    const [sign, option, low, high] = components;
    if (components.length !== 4
        || !(sign instanceof CharacterType) || sign.getLength() !== 1
        || !(option instanceof CharacterType) || option.getLength() !== 2
        || low.toABAP() !== high.toABAP()) {
      return `"${name}" has no line type of a ranges table`;
    }

    if (this.isArithmetic(left, input) && this.isNonNumeric(low)) {
      return "Arithmetic expression cannot be compared with a ranges table of a non-numeric type";
    }
    return undefined;
  }

  // a structure compared with an elementary field follows the conversion rule, see TypeUtils.structureFitsField
  private static isStructureFieldMismatch(operator: string | undefined, types: readonly (AbstractType | undefined)[]): boolean {
    if (operator === undefined || COMPARISON_OPERATORS.includes(operator) === false || types.length !== 2) {
      return false;
    }
    const fits = TypeUtils.structureFitsField(types[0], types[1]) ?? TypeUtils.structureFitsField(types[1], types[0]);
    return fits === false;
  }

  // the operand of IS [NOT] INITIAL, see InitialOperand
  private static checkInitialOperand(node: ExpressionNode, input: SyntaxInput): string | undefined {
    if (input.scope.getOpenABAP()) {
      return undefined;
    }
    const tokens = node.getChildren().filter(c => c instanceof TokenNode).map(c => c.getFirstToken().getStr().toUpperCase());
    if (tokens.includes("IS") === false || tokens[tokens.length - 1] !== "INITIAL") {
      return undefined;
    }
    const source = node.findDirectExpression(Expressions.Source);
    return source === undefined ? undefined : InitialOperand.check(source, input);
  }

  // a built-in function that returns a value, "IF strlen( s ).", is not a condition, unlike a predicate function,
  // "IF contains( ... ).", and a method of the class with the same name. Returns the name of the function.
  // Before 7.40 SP08 predicativeCallMessage reports it, like every other call
  private static valueFunctionName(chain: ExpressionNode, input: SyntaxInput): string | undefined {
    if (input.scope.getOpenABAP()
        || releaseAtLeast(input.scope.getRelease(), Release.v740sp08) === false
        || chain.getChildren().length !== 1) {
      return undefined;
    }
    const call = BuiltInCall.fromChain(chain, input);
    const name = call === undefined ? undefined : BuiltInCall.callName(call);
    return BuiltIn.isPredicate(name) === true ? undefined : name;
  }

  // a method call as a condition, "IF foo( ).", is a predicative method call from 7.40 SP08, a predicate function
  // like contains( ) is a condition by itself, its own release is checked with the call
  private static predicativeCallMessage(chain: ExpressionNode, input: SyntaxInput): string | undefined {
    if (input.scope.getOpenABAP() || releaseAtLeast(input.scope.getRelease(), Release.v740sp08)) {
      return undefined;
    }
    if (chain.getChildren().length === 1 && BuiltIn.isPredicate(chain.getFirstToken().getStr()) === true) {
      return undefined;
    }
    return "Predicative method calls require " + releaseText(Release.v740sp08);
  }

  // a predicate function, contains( ) or line_exists( ), is a relational expression and not a value,
  // it can stand alone as a condition or inside boolc( ) or xsdbool( ), but cannot be an operand of a comparison
  private static checkPredicateOperand(sources: readonly ExpressionNode[], input: SyntaxInput): string | undefined {
    if (input.scope.getOpenABAP()) {
      return undefined;
    }
    let message: string | undefined = undefined;
    for (const source of sources) {
      const name = BuiltInCall.nameOfSource(source, input);
      if (BuiltIn.isPredicate(name) === true) {
        Source.predicateReported(source);
        message = message ?? `Predicate function "${name}" cannot be the operand of a comparison`;
      }
    }
    return message;
  }

  // both operands of CO, CS, CP and the other operators for character-like data are character-like, with these
  // exceptions: an operand compared with a character-like expression is converted to text, a numeric built-in
  // function of a data object on the right takes any elementary operand on the left, and a calculation on the right
  // takes a numeric one
  private static lacksCharacterOperands(sources: readonly ExpressionNode[], types: readonly (AbstractType | undefined)[],
                                        typeUtils: TypeUtils, input: SyntaxInput): boolean {
    const [left, right] = sources;
    if (sources.every((s, i) => this.isTableBody(s) === false && typeUtils.isCharLikeForCompare(types[i]))) {
      return false;
    } else if (this.isCharacterExpression(left, input)) {
      return this.isConvertedToText(left, right, types[1], typeUtils, input) === false;
    } else if (this.isCharacterExpression(right, input)) {
      return this.isConvertedToText(right, left, types[0], typeUtils, input) === false;
    } else if (this.isNumericFunctionOfDataObject(right, input)) {
      return this.fitsNumericFunction(left, types[0], typeUtils, input) === false;
    } else if (this.isCalculation(right, input)) {
      return this.fitsNumericFunction(left, types[0], typeUtils, input) === false
        || this.isNonNumeric(TypeUtils.withoutHeader(types[0]));
    }
    return true;
  }

  // both operands of BYTE-CO, O and the other operators for byte-like data are byte-like, with an exception: a
  // numeric built-in function of a data object on the right, "x O xstrlen( y )", takes any elementary operand on the
  // left, but not a bit expression
  private static checkByteOperands(operator: string, sources: readonly ExpressionNode[],
                                   types: readonly (AbstractType | undefined)[], typeUtils: TypeUtils,
                                   input: SyntaxInput): string | undefined {
    const [left, right] = sources;
    if (sources.every((s, i) => this.isTableBody(s) === false && typeUtils.isByteLikeForCompare(types[i]))) {
      return undefined;
    } else if (this.isNumericFunctionOfDataObject(right, input)) {
      if (this.isBitExpression(left)) {
        return "Incompatible types for comparison";
      } else if (this.fitsNumericFunction(left, types[0], typeUtils, input)) {
        return undefined;
      }
    }
    return `${operator} operands must be byte-like (data type X or XSTRING)`;
  }

  // the operand compared with a character-like expression, "s && s CO i", is converted to text. This is not possible
  // for a calculation, a numeric or time stamp function, and when one of the two is in parentheses
  private static isConvertedToText(expression: ExpressionNode, operand: ExpressionNode, type: AbstractType | undefined,
                                   typeUtils: TypeUtils, input: SyntaxInput): boolean {
    if (parenthesized(expression) !== undefined
        || parenthesized(operand) !== undefined
        || this.isTableBody(operand)
        || this.isCalculation(operand, input)
        || this.isBitExpression(operand)) {
      return false;
    }
    const call = BuiltInCall.fromSource(operand, input);
    if (call !== undefined && (BuiltInCall.isNumeric(call) || BuiltInCall.returnType(call) instanceof UTCLongType)) {
      return false;
    }
    return typeUtils.isElementaryForCompare(type);
  }

  // when an operand is a character-like expression, "s && s", "|a|" or "to_upper( s )", no other operand of the
  // comparison can start with parentheses, "s && s = ( c )", "s && s = ( i + 1 )" or "s && s = ( i ) + 1", also for CO
  // and the other operators for character-like data and in BETWEEN. An operand of "&&" in parentheses is reported by
  // the string expression. Returns the operand to report
  private static checkCharacterExpressionParentheses(node: ExpressionNode, sources: readonly ExpressionNode[],
                                                     input: SyntaxInput): ExpressionNode | undefined {
    const operator = node.findDirectExpression(Expressions.CompareOperator)?.concatTokens().toUpperCase();
    const comparison = operator !== undefined
      && (COMPARISON_OPERATORS.includes(operator) || CHARACTER_OPERATORS.includes(operator));
    if (comparison === false && node.findDirectTokenByText("BETWEEN") === undefined) {
      return undefined;
    }

    const expression = sources.find(s => startsWithParenthesis(s) === false && this.isCharacterExpression(s, input));
    if (expression === undefined) {
      return undefined;
    }
    return sources.find(s => s !== expression
      && startsWithParenthesis(s)
      && s.findDirectTokenByText("&&") === undefined);
  }

  // the left operand when the right one is a numeric built-in function, "i CO strlen( s )": elementary, but not a time
  // stamp or an enumerated type, and not calculated
  private static fitsNumericFunction(source: ExpressionNode, type: AbstractType | undefined, typeUtils: TypeUtils,
                                     input: SyntaxInput): boolean {
    const field = TypeUtils.withoutHeader(type);
    return typeUtils.isElementaryForCompare(type)
      && !(field instanceof UTCLongType)
      && !(field instanceof EnumType)
      && this.isTableBody(source) === false
      && this.isCalculation(source, input) === false
      && this.isBitExpression(source) === false
      && this.isCharacterExpression(source, input) === false;
  }

  // "i + 1", or a numeric built-in function of more than a data object, "strlen( lcl=>get( ) )" or "strlen( s && s )"
  private static isCalculation(source: ExpressionNode, input: SyntaxInput): boolean {
    if (this.isArithmetic(source, input)) {
      return true;
    }
    const call = BuiltInCall.fromSource(withoutParentheses(source), input);
    return call !== undefined && BuiltInCall.isNumeric(call) && BuiltInCall.hasDataObjectArgument(call) === false;
  }

  // "tab[]" is the table itself, while its type is that of "tab", which can be a header line
  private static isTableBody(source: ExpressionNode): boolean {
    return source.findDirectExpression(Expressions.FieldChain)?.findDirectExpression(Expressions.TableBody) !== undefined;
  }

  // "strlen( s )" or "lines( tab )", also in parentheses
  private static isNumericFunctionOfDataObject(source: ExpressionNode, input: SyntaxInput): boolean {
    const call = BuiltInCall.fromSource(withoutParentheses(source), input);
    return call !== undefined && BuiltInCall.isNumeric(call) && BuiltInCall.hasDataObjectArgument(call);
  }

  // "a && b", a string template, or a built-in function with a character-like result, "to_upper( a )" or
  // "boolc( a = b )", also in parentheses
  public static isCharacterExpression(source: ExpressionNode, input: SyntaxInput): boolean {
    const operand = withoutParentheses(source);
    const first = operand.getFirstChild();
    if (operand.findDirectTokenByText("&&") !== undefined || first?.get() instanceof Expressions.StringTemplate) {
      return true;
    } else if (first instanceof TokenNode && ["BOOLC", "XSDBOOL"].includes(first.getFirstToken().getStr().toUpperCase())) {
      return true;
    }
    const call = BuiltInCall.fromSource(operand, input);
    const returning = call === undefined ? undefined : BuiltInCall.returnType(call);
    return returning instanceof StringType || returning instanceof CharacterType;
  }

  // "a BIT-AND b", "BIT-NOT a", "bit-set( n )" or "boolx( bool = a = b bit = n )", also in parentheses
  public static isBitExpression(source: ExpressionNode): boolean {
    const operand = withoutParentheses(source);
    const first = operand.getFirstChild();
    if (first instanceof TokenNode && ["BIT", "BOOLX"].includes(first.getFirstToken().getStr().toUpperCase())) {
      return true;
    }
    return operand.findDirectExpressions(Expressions.ArithOperator)
      .some(o => o.concatTokens().toUpperCase().startsWith("BIT-"));
  }

  // two operands without a comparison type, eg. a date and a time, also as operand and bound of BETWEEN. The
  // operators for character-like and byte-like operands, like CS or O, have their own rules
  private static lacksComparisonType(node: ExpressionNode, types: readonly (AbstractType | undefined)[],
                                     typeUtils: TypeUtils): boolean {
    const operator = node.findDirectExpression(Expressions.CompareOperator)?.concatTokens().toUpperCase();
    let pairs: [number, number][] = [];
    if (operator !== undefined && COMPARISON_OPERATORS.includes(operator) && types.length === 2) {
      pairs = [[0, 1]];
    } else if (node.findDirectTokenByText("BETWEEN") !== undefined && types.length === 3) {
      pairs = [[0, 1], [0, 2]];
    }
    return pairs.some(([a, b]) => typeUtils.hasComparisonType(types[a], types[b]) === false);
  }

  // a built-in function with a numeric result, "strlen( s )", cannot be compared with a character-like expression,
  // "s && s", or a bit expression, "x BIT-AND x", while a field of the same type is possible. The three operands of
  // BETWEEN belong to one comparison. The operators for character-like and byte-like operands have their own rules
  private static checkNumericFunctionOperand(node: ExpressionNode, sources: readonly ExpressionNode[],
                                             input: SyntaxInput): string | undefined {
    const operator = node.findDirectExpression(Expressions.CompareOperator)?.concatTokens().toUpperCase();
    const comparison = operator !== undefined && COMPARISON_OPERATORS.includes(operator);
    if (comparison === false && node.findDirectTokenByText("BETWEEN") === undefined) {
      return undefined;
    }

    const expression = sources.find(s => this.isCharacterExpression(s, input) || this.isBitExpression(s));
    if (expression === undefined) {
      return undefined;
    }
    for (const source of sources) {
      const call = BuiltInCall.fromSource(withoutParentheses(source), input);
      if (call !== undefined && BuiltInCall.isNumeric(call)) {
        const kind = this.isBitExpression(expression) ? "bit" : "character-like";
        return `Numeric function "${BuiltInCall.callName(call)}" cannot be compared with a ${kind} expression`;
      }
    }
    return undefined;
  }

  // an arithmetic expression can only be compared with a numeric operand or another arithmetic expression,
  // a character-like, byte-like, date, time or structured operand is expected to be a syntax error,
  // the operand can be made an arithmetic expression with a "+" in front, "+ lv_c". The three operands of
  // BETWEEN share one calculation, so an arithmetic expression among them applies to the two others
  private static checkArithmeticOperands(node: ExpressionNode, sources: readonly ExpressionNode[],
                                         types: readonly (AbstractType | undefined)[],
                                         input: SyntaxInput): string | undefined {
    const comparison = node.findDirectExpression(Expressions.CompareOperator) !== undefined && sources.length === 2;
    const between = node.findDirectTokenByText("BETWEEN") !== undefined && sources.length === 3;
    if (comparison === false && between === false) {
      return undefined;
    }

    const arithmetic = sources.map(s => this.isArithmetic(s, input));
    if (arithmetic.includes(true) === false) {
      return undefined;
    }

    for (let i = 0; i < sources.length; i++) {
      if (arithmetic[i] === true) {
        continue;
      } else if (types[i] instanceof UTCLongType) {
        return `A time stamp of type utclong cannot be compared with an arithmetic expression`;
      } else if (this.isNonNumeric(types[i]) === true) {
        const operand = sources[i].concatTokens();
        return `Arithmetic expression cannot be compared with non-numeric operand "${operand}", use "+ ${operand}"`;
      }
    }
    return undefined;
  }

  // "a + b", "- a", "( a * b )", "ipow( base = a exp = b )" or "abs( a + b )",
  // but not "( a )", "abs( a )", "a && b" or "a BIT-AND b"
  public static isArithmetic(source: ExpressionNode, input: SyntaxInput): boolean {
    const operand = withoutParentheses(source);
    return isArithmetic(operand, {bit: false}) || this.isArithmeticFunction(operand, input);
  }

  // a built-in numeric function is part of a calculation when it has several parameters, or when its argument
  // is calculated itself, "abs( a + b )" or "abs( strlen( s ) )". Of a data object it is a value of its own
  private static isArithmeticFunction(source: ExpressionNode, input: SyntaxInput): boolean {
    const call = BuiltInCall.fromSource(source, input);
    if (call === undefined) {
      return false;
    }
    const release = input.scope.getRelease();
    const kind = BuiltIn.numericKind(BuiltInCall.callName(call), release);
    if (kind === BuiltinNumericKind.Calculation) {
      return true;
    } else if (kind !== BuiltinNumericKind.Unary) {
      return false;
    }

    const argument = BuiltInCall.unnamedArgument(call);
    if (argument === undefined) {
      return false;
    }
    const inner = BuiltIn.numericKind(BuiltInCall.nameOfSource(argument, input), release);
    return this.isArithmetic(argument, input) || inner === BuiltinNumericKind.Unary || inner === BuiltinNumericKind.Length;
  }

  private static isNonNumeric(type: AbstractType | undefined): boolean {
    return type instanceof CharacterType
      || type instanceof StringType
      || type instanceof NumericType
      || type instanceof DateType
      || type instanceof TimeType
      || type instanceof HexType
      || type instanceof XStringType
      || type instanceof StructureType
      || type instanceof CLikeType
      || type instanceof CSequenceType
      || type instanceof CGenericType
      || type instanceof NGenericType
      || type instanceof XSequenceType
      || type instanceof XGenericType;
  }
}
