import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../nodes";
import {CharacterType, DateType, DecFloat16Type, DecFloat34Type, DecFloatType, FloatType, HexType, Integer8Type, IntegerType,
  NumericType, PackedType, StringType, TimeType, UTCLongType, XStringType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {DDIC} from "../../ddic";
import {Issue} from "../../issue";
import {LanguageVersion, Release, releaseAtLeast} from "../../version";
import {CurrentScope} from "./_current_scope";
import {SyntaxInput} from "./_syntax_input";
import {Constant} from "./expressions/constant";
import {FieldChain} from "./expressions/field_chain";

export type FieldTypeLookup = (code: string) => AbstractType | undefined;
export type SQLNode = ExpressionNode | TokenNode;
/** host: an ABAP variable, behind "@" */
type SQLOperand = {node: ExpressionNode, host: boolean};

const operatorTokens = new Set(["+", "-", "*", "/", "&&"]);
// functions with a result of type INT4
const integerFunctions = new Set(["LENGTH", "INSTR", "LOCATE", "DATS_IS_VALID", "DATS_DAYS_BETWEEN"]);
// types without a length, the common type of operands that all have the same one
const sameKind = [StringType, XStringType, FloatType, UTCLongType];
// the result has the type of the argument, also with another length of its value
const sameTypeAsFirstArgument = new Set(["UPPER", "LOWER", "LTRIM", "RTRIM"]);

/** The types of SQL expressions in the SELECT list. Every method returns undefined if the type is not known,
 *  a wrong type would give errors for valid code */
export class SQLExpressionType {
  private readonly lookup: FieldTypeLookup;
  private readonly input: SyntaxInput;

  public constructor(lookup: FieldTypeLookup, input: SyntaxInput) {
    this.lookup = lookup;
    this.input = input;
  }

  public static countResultType(scope: CurrentScope): AbstractType {
    if (releaseAtLeast(scope.getRelease(), Release.v750)
        || scope.getOpenABAP()
        || scope.getLanguageVersion() === LanguageVersion.Cloud) {
      return new Integer8Type();
    } else {
      return IntegerType.get();
    }
  }

  /** the operands and operators of an expression, parentheses are dropped as they do not change the type */
  public static split(nodes: readonly SQLNode[]): {operands: SQLOperand[], operators: string[]} {
    const operands: SQLOperand[] = [];
    const operators: string[] = [];
    let host = false;
    for (const node of nodes) {
      if (node instanceof ExpressionNode) {
        const type = node.get();
        if (host === false && (type instanceof Expressions.SQLFunctionInput || type instanceof Expressions.SQLSource)) {
          const inner = this.split(node.getChildren());
          operands.push(...inner.operands);
          operators.push(...inner.operators);
        } else {
          operands.push({node, host});
        }
        host = false;
        continue;
      }
      const str = node.concatTokens();
      if (str === "@") {
        host = true;
      } else if (operatorTokens.has(str)) {
        operators.push(str);
      }
    }
    return {operands, operators};
  }

  /** the type of the expression the nodes are the operands, operators and parentheses of */
  public infer(nodes: readonly SQLNode[]): AbstractType | undefined {
    const {operands, operators} = SQLExpressionType.split(nodes);
    if (operators.length === 0) {
      return operands.length === 1 ? this.operandType(operands[0]) : undefined;
    }

    const types: AbstractType[] = [];
    for (const operand of operands) {
      const type = this.operandType(operand);
      if (type === undefined) {
        return undefined;
      }
      types.push(type);
    }
    if (operators.includes("&&") === false) {
      return this.calculationType(types);
    } else if (operators.every(o => o === "&&") && types.every(t => t instanceof CharacterType)) {
      return this.concatenatedType(types);
    }
    return undefined;
  }

  private operandType(operand: SQLOperand): AbstractType | undefined {
    const {node, host} = operand;
    if (host) {
      return this.hostType(node);
    }
    const type = node.get();
    if (type instanceof Expressions.SQLFieldName || type instanceof Expressions.SQLAliasField) {
      return this.lookup(node.concatTokens().toUpperCase());
    } else if (type instanceof Expressions.Constant) {
      return this.constantType(node);
    } else if (type instanceof Expressions.SimpleSource3) {
      const constant = node.findDirectExpression(Expressions.Constant);
      return constant ? this.constantType(constant) : undefined;
    } else if (type instanceof Expressions.SQLFunction) {
      return this.functionType(node);
    } else if (type instanceof Expressions.SQLAggregation) {
      return this.aggregationType(node);
    } else if (type instanceof Expressions.SQLCase) {
      return this.caseType(node);
    } else if (type instanceof Expressions.SQLTypedLiteral) {
      return this.typedLiteralType(node);
    }
    return undefined;
  }

  /** "@var" or "@( var )", the type of an ABAP expression in the parentheses is not inferred */
  private hostType(node: ExpressionNode): AbstractType | undefined {
    const single = node.getChildren().length === 1 ? node.getFirstChild() : undefined;
    const chain = [node, single].find(n => n?.get() instanceof Expressions.SimpleFieldChain2
      || n?.get() instanceof Expressions.FieldChain);
    if (!(chain instanceof ExpressionNode)) {
      return undefined;
    }
    // only resolve the type here, errors for the host variable are not reported by this lookup
    const issues: Issue[] = [];
    const type = FieldChain.runSyntax(chain, {...this.input, issues});
    // a generic host type cannot type the inline declaration, keep it voided
    if (issues.length > 0 || type === undefined || type.isGeneric()) {
      return undefined;
    }
    return type;
  }

  /** the type without the mark that it is from a literal, it is the type of a column */
  private constantType(node: ExpressionNode): AbstractType | undefined {
    const type = Constant.runSyntax(node);
    if (type instanceof CharacterType) {
      return new CharacterType(type.getLength());
    } else if (type instanceof PackedType) {
      return new PackedType(type.getLength(), type.getDecimals());
    } else if (type instanceof IntegerType) {
      return IntegerType.get();
    }
    return StringType.get();
  }

  /** CHAR`abc`, the length is the one of the text */
  private typedLiteralType(node: ExpressionNode): AbstractType | undefined {
    const name = node.getFirstToken().getStr().toUpperCase();
    const literal = node.getLastToken().getStr();
    const length = literal.substring(1, literal.length - 1).replace(/``/g, "`").length;
    if (["DEC", "CURR", "QUAN"].includes(name) || length === 0) {
      return undefined;
    }
    if (name === "UNIT") {
      return this.unitType(Math.max(2, length));
    }
    return this.dictionaryType(name, name === "RAW" ? Math.ceil(length / 2) : length);
  }

  /** the dictionary type UNIT has 2 or 3 characters */
  private unitType(length: number | undefined): AbstractType | undefined {
    return length === 2 || length === 3 ? new CharacterType(length) : undefined;
  }

  private dictionaryType(name: string, length?: number, decimals?: number): AbstractType {
    return new DDIC(this.input.scope.getRegistry()).textToType({
      text: name, length: length?.toString(), decimals: decimals?.toString(), infoText: "SQL expression"});
  }

  /** the type of a calculation, or of a value with a sign */
  private calculationType(types: AbstractType[]): AbstractType | undefined {
    if (types.length === 1 && types[0] instanceof PackedType) {
      return types[0];
    }
    const numbers = [DecFloat34Type, DecFloat16Type, PackedType, FloatType, Integer8Type, IntegerType];
    const has = (c: typeof numbers[number]) => types.some(t => t instanceof c);
    if (types.length === 0 || types.some(t => numbers.some(c => t instanceof c) === false)) {
      return undefined;
    } else if (has(DecFloat34Type)) {
      return new DecFloat34Type();
    } else if (has(DecFloat16Type)) {
      return new DecFloat16Type();
    } else if (has(PackedType)) {
      // the length depends on the number of digits in the dictionary, which the packed type does not have
      return undefined;
    } else if (has(FloatType)) {
      return new FloatType();
    }
    return has(Integer8Type) ? new Integer8Type() : IntegerType.get();
  }

  /** the number of characters of a type that is a text for ABAP SQL */
  private static textLength(type: AbstractType | undefined): number | undefined {
    if (type instanceof CharacterType || type instanceof NumericType) {
      return type.getLength();
    } else if (type instanceof DateType) {
      return 8;
    } else if (type instanceof TimeType) {
      return 6;
    }
    return undefined;
  }

  private concatenatedType(types: (AbstractType | undefined)[], spaces = 0): AbstractType | undefined {
    let length = spaces;
    for (const type of types) {
      const part = SQLExpressionType.textLength(type);
      if (part === undefined) {
        return undefined;
      }
      length += part;
    }
    return new CharacterType(length);
  }

  /** the type of an expression that has the value of one of several operands, CASE and COALESCE */
  private commonType(types: (AbstractType | undefined)[]): AbstractType | undefined {
    const first = types[0];
    if (first === undefined || types.length === 1) {
      return first;
    }

    const lengths = types.map(t => SQLExpressionType.textLength(t));
    if (lengths.every((l): l is number => l !== undefined)) {
      const length = Math.max(...lengths);
      if (types.every(t => t instanceof NumericType)) {
        return new NumericType(length);
      } else if (types.every(t => t instanceof DateType) || types.every(t => t instanceof TimeType)) {
        return first;
      }
      return new CharacterType(length);
    } else if (sameKind.some(c => types.every(t => t instanceof c))) {
      return first;
    } else if (types.every(t => t instanceof StringType || SQLExpressionType.textLength(t) !== undefined)) {
      return StringType.get();
    } else if (types.every((t): t is IntegerType => t instanceof IntegerType)) {
      const bytes = types.map(t => t.getBytes());
      return IntegerType.get(undefined, bytes.includes(4) ? 4 : bytes.includes(2) ? 2 : 1);
    } else if (types.every((t): t is PackedType => t instanceof PackedType)) {
      const [packed] = types;
      return types.every(t => t.getLength() === packed.getLength() && t.getDecimals() === packed.getDecimals()) ? packed : undefined;
    } else if (types.every((t): t is HexType => t instanceof HexType)) {
      const [hex] = types;
      return types.every(t => t.getLength() === hex.getLength()) ? hex : undefined;
    } else if (types.some(t => t === undefined || t instanceof FloatType)) {
      return undefined;
    }
    return this.calculationType(types as AbstractType[]);
  }

  private static isNull(nodes: readonly SQLNode[]): boolean {
    return nodes.length === 1 && nodes[0].concatTokens().toUpperCase() === "NULL";
  }

  /** the results behind THEN and ELSE */
  private caseType(node: ExpressionNode): AbstractType | undefined {
    const results: SQLNode[][] = [];
    let current: SQLNode[] | undefined;
    for (const child of node.getChildren()) {
      const keyword = child instanceof ExpressionNode ? "" : child.concatTokens().toUpperCase();
      if (keyword === "THEN" || keyword === "ELSE") {
        current = [];
        results.push(current);
      } else if (keyword === "WHEN" || keyword === "END") {
        current = undefined;
      } else {
        current?.push(child);
      }
    }
    return this.commonType(results.filter(r => SQLExpressionType.isNull(r) === false).map(r => this.infer(r)));
  }

  private aggregationType(node: ExpressionNode): AbstractType | undefined {
    const name = node.getFirstToken().getStr().toUpperCase();
    if (name === "COUNT") {
      return SQLExpressionType.countResultType(this.input.scope);
    } else if (name !== "MAX" && name !== "MIN" && name !== "SUM" && name !== "AVG") {
      return undefined;
    }

    // without SQL expressions in the release the argument is the name of the field
    const argument = node.findDirectExpression(Expressions.SQLFieldName) ?? node.findDirectExpression(Expressions.SQLFunctionInput);
    const type = argument ? this.infer([argument]) : undefined;
    if (name !== "AVG") {
      // the result has the type of the argument
      return type;
    }
    return node.findDirectTokenByText("AS") ? this.averageCastType(node) : this.averageType(type);
  }

  /** AVG( field ), the result is of type FLTP, or a decimal floating point number if the field is one */
  private averageType(type: AbstractType | undefined): AbstractType | undefined {
    if (type instanceof DecFloatType || type instanceof DecFloat16Type || type instanceof DecFloat34Type) {
      return type;
    } else if (type instanceof IntegerType || type instanceof PackedType || type instanceof FloatType) {
      return new FloatType();
    }
    return undefined;
  }

  /** AVG( field AS dtype ) */
  private averageCastType(node: ExpressionNode): AbstractType | undefined {
    if (node.findDirectTokenByText("D16N")) {
      return new DecFloat16Type();
    } else if (node.findDirectTokenByText("D34N")) {
      return new DecFloat34Type();
    } else if (node.findDirectTokenByText("FLTP")) {
      return new FloatType();
    }
    // DEC, CURR and QUAN, the first input is the field
    const [length, decimals] = node.findDirectExpressions(Expressions.SQLFunctionInput).slice(1).map(e => this.numberOf(e));
    if (length === undefined || decimals === undefined || length === 0) {
      return undefined;
    }
    return new PackedType(Math.floor(length / 2) + 1, decimals);
  }

  /** the value of a number without a sign */
  private numberOf(node: ExpressionNode | undefined): number | undefined {
    const str = node?.concatTokens() ?? "";
    return /^\d+$/.test(str) ? parseInt(str, 10) : undefined;
  }

  private functionType(node: ExpressionNode): AbstractType | undefined {
    const name = node.getFirstToken().getStr().toUpperCase();
    const inputs = node.findDirectExpressions(Expressions.SQLFunctionInput);
    if (name === "CAST") {
      return this.castType(node);
    } else if (integerFunctions.has(name)) {
      return IntegerType.get();
    } else if (name === "DATS_ADD_DAYS" || name === "DATS_ADD_MONTHS") {
      return new DateType();
    } else if (name === "COALESCE") {
      return this.commonType(inputs.filter(i => SQLExpressionType.isNull(i.getChildren()) === false).map(i => this.infer([i])));
    } else if (inputs.length === 0) {
      return undefined;
    }

    const first = this.infer([inputs[0]]);
    if (name === "ABS") {
      return first ? this.calculationType([first]) : undefined;
    } else if (name === "DIV" || name === "MOD") {
      const second = this.infer([inputs[1]]);
      const isInteger = (t: AbstractType | undefined) => t instanceof IntegerType || t instanceof Integer8Type;
      return isInteger(first) && isInteger(second) ? this.commonType([first, second]) : undefined;
    } else if (name === "DIVISION") {
      return this.divisionType(inputs);
    } else if (name === "CONCAT") {
      const second = this.infer([inputs[1]]);
      if (first && second && (first instanceof StringType || second instanceof StringType)) {
        return StringType.get();
      }
      return this.concatenatedType([first, second]);
    } else if (name === "CONCAT_WITH_SPACE") {
      const spaces = this.numberOf(inputs[2]);
      return spaces === undefined ? undefined : this.concatenatedType([first, this.infer([inputs[1]])], spaces);
    } else if (name === "SUBSTRING" && first instanceof StringType) {
      return this.numberOf(inputs[2]) ? first : undefined;
    } else if (name === "SUBSTRING" || name === "LEFT" || name === "RIGHT" || name === "LPAD" || name === "RPAD") {
      const length = this.numberOf(inputs[name === "SUBSTRING" ? 2 : 1]);
      return length && SQLExpressionType.textLength(first) !== undefined ? new CharacterType(length) : undefined;
    } else if (sameTypeAsFirstArgument.has(name)) {
      return first instanceof StringType || first instanceof CharacterType ? first : this.concatenatedType([first]);
    }
    return undefined;
  }

  /** CAST( operand AS dtype ), without a length it is the one of the operand */
  private castType(node: ExpressionNode): AbstractType | undefined {
    const children = node.getChildren();
    const as = children.findIndex(c => !(c instanceof ExpressionNode) && c.concatTokens().toUpperCase() === "AS");
    const name = children[as + 1].concatTokens().toUpperCase();
    if (name === "SSTRING") {
      return StringType.get();
    } else if (node.findDirectTokenByText("@")) {
      // the length is a constant
      return undefined;
    }

    const lengths = node.findDirectExpressions(Expressions.Integer);
    if (lengths.length === 0) {
      return this.castTypeWithoutLength(name, this.infer(children.slice(2, as)));
    }
    const [length, decimals] = lengths.map(i => this.numberOf(i));
    if (length === undefined || length === 0) {
      return undefined;
    }
    return name === "UNIT" ? this.unitType(length) : this.dictionaryType(name, length, decimals);
  }

  private castTypeWithoutLength(name: string, operand: AbstractType | undefined): AbstractType | undefined {
    const text = SQLExpressionType.textLength(operand);
    switch (name) {
      case "CHAR":
      case "NUMC":
        return text === undefined ? undefined : this.dictionaryType(name, text);
      case "UNIT":
        return this.unitType(text);
      case "RAW":
        return operand instanceof HexType ? operand : undefined;
      case "DEC":
      case "CURR":
      case "QUAN":
        return operand instanceof PackedType ? operand : undefined;
      default:
        return this.dictionaryType(name);
    }
  }

  /** DIVISION( dividend, divisor, decimals ) with integers, packed with the digits of the dividend and the decimals */
  private divisionType(inputs: readonly ExpressionNode[]): AbstractType | undefined {
    const decimals = this.numberOf(inputs[2]);
    // the result of a calculation has more digits than its type
    const isCalculation = inputs[0].getTokens().some(t => operatorTokens.has(t.getStr()));
    const dividend = this.infer([inputs[0]]);
    const divisor = this.infer([inputs[1]]);
    if (decimals === undefined || isCalculation || !(divisor instanceof IntegerType || divisor instanceof Integer8Type)) {
      return undefined;
    }

    let digits: number;
    if (dividend instanceof Integer8Type) {
      digits = 19;
    } else if (dividend instanceof IntegerType) {
      digits = {1: 3, 2: 5, 4: 10}[dividend.getBytes()];
    } else {
      return undefined;
    }
    digits += decimals;
    return digits > 31 ? undefined : new PackedType(Math.ceil((digits + 1) / 2), decimals);
  }
}
