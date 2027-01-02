import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {For} from "./for";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {AbstractType} from "../../types/basic/_abstract_type";
import {Let} from "./let";
import {FieldAssignment} from "./field_assignment";
import {AnyType, CharacterType, DecFloat16Type, DecFloat34Type, DecFloatType, FloatType, HexType, Integer8Type, IntegerType, NGenericType, NumericType, PackedType, StringType, TableAccessType, TableType, UnknownType, VoidType, XStringType} from "../../types/basic";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {TypeUtils} from "../_type_utils";
import {checkDynamicKeyNames} from "../_using_key";
import {removeEscape} from "../../4_file_information/_identifier";

export class ValueBody {
  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType: AbstractType | undefined,
    /** the operand behind BASE gave the type and is checked already */
    baseChecked = false): AbstractType | undefined {

    if (node === undefined) {
      return targetType;
    }

    let letScoped = false;
    const letNode = node.findDirectExpression(Expressions.Let);
    if (letNode) {
      letScoped = Let.runSyntax(letNode, input);
    }

    let forScopes = 0;
    for (const forNode of node.findDirectExpressions(Expressions.For) || []) {
      const scoped = For.runSyntax(forNode, input);
      if (scoped === true) {
        forScopes++;
      }
    }

    const fields = new Set<string>();
    const hasTableLines = node.findDirectExpression(Expressions.ValueBodyLine) !== undefined;
    for (const child of node.getChildren()) {
      if (!(child instanceof ExpressionNode)) {
        continue;
      } else if (child.get() instanceof Expressions.FieldAssignment) {
        const fieldname = removeEscape(child.findDirectExpression(Expressions.FieldSub)?.concatTokens() ?? "").toUpperCase();
        if (fieldname && hasTableLines === false && fields.has(fieldname)) {
          const message = "Duplicate field assignment";
          input.issues.push(syntaxIssue(input, child.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
        if (fieldname) {
          fields.add(fieldname);
        }
      } else if (child.get() instanceof Expressions.ValueBodyLine) {
        const rowFields = new Set(fields);
        for (const assignment of child.findDirectExpressions(Expressions.FieldAssignment)) {
          const fieldname = removeEscape(assignment.findDirectExpression(Expressions.FieldSub)?.concatTokens() ?? "").toUpperCase();
          if (fieldname && rowFields.has(fieldname)) {
            const message = "Duplicate field assignment";
            input.issues.push(syntaxIssue(input, assignment.getFirstToken(), message));
            return VoidType.get(CheckSyntaxKey);
          }
          if (fieldname) {
            rowFields.add(fieldname);
          }
        }
      }
    }

    for (const s of node.findDirectExpressions(Expressions.FieldAssignment)) {
      FieldAssignment.runSyntax(s, input, targetType);
    }

    // a single value, its DEFAULT, the BASE and the rows, "VALUE #( ( i ) )", "VALUE #( BASE tab ( LINES OF tab ) )"
    const operands = [
      ...node.findDirectExpressions(Expressions.Source),
      ...node.findDirectExpression(Expressions.ValueBase)?.findDirectExpressions(Expressions.Source) || [],
    ];
    for (const line of node.findDirectExpressions(Expressions.ValueBodyLine)) {
      operands.push(...line.findDirectExpressions(Expressions.Source));
      for (const lines of line.findDirectExpressions(Expressions.ValueBodyLines)) {
        const tab = lines.findExpressionAfterToken("OF");
        if (tab !== undefined) {
          operands.push(tab);
        }
      }
    }
    for (const operand of operands) {
      checkParenthesizedOperand(operand, input);
    }

    if (node.findDirectTokenByText("OPTIONAL") || node.findDirectTokenByText("DEFAULT")) {
      // the additions take a table expression as the only argument, not a calculation with one
      const argument = node.findDirectExpression(Expressions.Source);
      const chain = argument?.getChildren().length === 1 ? argument.findDirectExpression(Expressions.FieldChain) : undefined;
      if (argument !== undefined
          && (argument.getChildren().length > 1
          || (chain !== undefined && chain.findDirectExpression(Expressions.TableExpression) === undefined))) {
        const message = "OPTIONAL and DEFAULT require a table expression as the argument";
        input.issues.push(syntaxIssue(input, argument.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      }
    }

    let type: AbstractType | undefined = undefined; // todo, this is only correct if there is a single source in the body
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      type = Source.runSyntax(s, input, type);
    }
    for (const s of node.findDirectExpression(Expressions.ValueBase)?.findDirectExpressions(Expressions.Source) || []) {
      if (baseChecked === false) {
        type = Source.runSyntax(s, input, type);
      }
    }

    for (const foo of node.findDirectExpressions(Expressions.ValueBodyLine)) {
      if (!(targetType instanceof TableType)
          && !(targetType instanceof UnknownType)
          && !(targetType instanceof AnyType)
          && targetType !== undefined
          && !(targetType instanceof VoidType)) {
        const message = "Value, not a table type";
        input.issues.push(syntaxIssue(input, foo.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      }
      let rowType: AbstractType | undefined = targetType;
      if (targetType instanceof TableType) {
        rowType = targetType.getRowType();
      }

      for (const l of foo.findDirectExpressions(Expressions.ValueBodyLines)) {
        checkDynamicKeyNames(l, input);
        for (const s of l.findDirectExpressions(Expressions.Source)) {
// LINES OF ?? todo, pass type,
          Source.runSyntax(s, input);
        }
      }
      for (const s of foo.findDirectExpressions(Expressions.FieldAssignment)) {
        FieldAssignment.runSyntax(s, input, rowType);
      }
      for (const s of foo.findDirectExpressions(Expressions.Source)) {
        const sourceType = Source.runSyntax(s, input, rowType);
        this.checkRow(s, sourceType, rowType, targetType, input);
      }
    }

    if (letScoped === true) {
      input.scope.pop(node.getLastToken().getEnd());
    }

    for (let i = 0; i < forScopes; i++) {
      input.scope.pop(node.getLastToken().getEnd());
    }

    if (targetType?.isGeneric() && type) {
      return type;
    }
    return targetType ? targetType : type;
  }

  /** a source given as a row of a table, "VALUE ty_tab( ( val ) )" or "NEW ty_tab( ( val ) )", it must fit the row type */
  public static checkRow(s: ExpressionNode, sourceType: AbstractType | undefined, rowType: AbstractType | undefined,
                         targetType: AbstractType | undefined, input: SyntaxInput): void {
    const sourceKind = new TypeUtils(input.scope).isPackedConstant(sourceType) ? "p" : this.numericKind(sourceType);
    if ((rowType instanceof StringType || rowType instanceof XStringType) && sourceType instanceof CharacterType) {
      const message = "VALUE, source type CharacterType not compatible with " + rowType.constructor.name;
      input.issues.push(syntaxIssue(input, s.getFirstToken(), message));
    } else if (this.isDataObject(s)
        && this.numericKind(rowType) !== undefined
        && sourceKind !== undefined
        && this.numericKind(rowType) !== sourceKind) {
// a data object given as a row must be compatible with the row type, it is not converted
      const message = `VALUE, source type ${sourceKind} not compatible with row type ${this.numericKind(rowType)}`;
      input.issues.push(syntaxIssue(input, s.getFirstToken(), message));
    } else if (rowType instanceof IntegerType
        && sourceType instanceof NumericType
        && !(sourceType instanceof NGenericType)
        && this.isDataObject(s)) {
// neither is a numeric text, the generic n is not checked
      const message = "VALUE, source type n not compatible with row type i";
      input.issues.push(syntaxIssue(input, s.getFirstToken(), message));
    } else if (rowType instanceof PackedType
        && rowType.getDecimals() > 0
        && sourceType instanceof IntegerType
        && this.isConstant(s)) {
// an integer literal given as a row is not converted to a packed row type with decimals
      const message = `VALUE, source type i not compatible with row type ${rowType.toABAP()}`;
      input.issues.push(syntaxIssue(input, s.getFirstToken(), message));
    } else if (rowType instanceof NumericType
        && sourceType instanceof CharacterType
        && this.isConstant(s)) {
// a text literal given as a row is not converted to a numeric text row type
      const message = `VALUE, source type c LENGTH ${sourceType.getLength()} not compatible ` +
        `with row type n LENGTH ${rowType.getLength()}`;
      input.issues.push(syntaxIssue(input, s.getFirstToken(), message));
    } else if (rowType instanceof CharacterType
        && sourceType instanceof StringType
        && this.isConstant(s)) {
// a string literal given as a row is not converted to a character row type
      const message = `VALUE, source type string not compatible with row type c LENGTH ${rowType.getLength()}`;
      input.issues.push(syntaxIssue(input, s.getFirstToken(), message));
    } else if (this.insertsUsingTableKey(targetType)) {
// only STANDARD tables append the rows, and thus allow padding of shorter c and x values
      const row = this.characterOrHexLength(rowType);
      const source = this.characterOrHexLength(sourceType);
      if (row !== undefined
          && source !== undefined
          && row.abap === source.abap
          && row.length !== source.length) {
        const message = `VALUE, source type ${source.abap} LENGTH ${source.length} not compatible ` +
          `with row type ${row.abap} LENGTH ${row.length}`;
        input.issues.push(syntaxIssue(input, s.getFirstToken(), message));
      }
    }
  }

  /** SORTED and HASHED tables insert the constructed rows using the table key, which
   * requires the rows to be compatible with the row type. STANDARD tables only append
   * the rows, so shorter c and x values are padded on the right instead. */
  private static insertsUsingTableKey(targetType: AbstractType | undefined): boolean {
    if (!(targetType instanceof TableType)) {
      return false;
    }
    const accessType = targetType.getAccessType();
    return accessType === TableAccessType.sorted || accessType === TableAccessType.hashed;
  }

  /** true for a row given as a single data object, a literal or a variable, not an expression */
  private static isDataObject(source: ExpressionNode): boolean {
    const children = source.getChildren();
    return children.length === 1
      && children[0] instanceof ExpressionNode
      && (children[0].get() instanceof Expressions.Constant || children[0].get() instanceof Expressions.FieldChain);
  }

  /** true for a row given as a single literal */
  private static isConstant(source: ExpressionNode): boolean {
    const children = source.getChildren();
    return children.length === 1
      && children[0] instanceof ExpressionNode
      && children[0].get() instanceof Expressions.Constant;
  }

  private static numericKind(type: AbstractType | undefined): string | undefined {
    const kinds = [IntegerType, Integer8Type, FloatType, DecFloat16Type, DecFloat34Type, DecFloatType];
    return type !== undefined && kinds.some(k => type instanceof k) ? type.toABAP() : undefined;
  }

  private static characterOrHexLength(type: AbstractType | undefined): {abap: string, length: number} | undefined {
    if (type instanceof CharacterType) {
      return {abap: "c", length: type.getLength()};
    } else if (type instanceof HexType) {
      return {abap: "x", length: type.getLength()};
    }
    return undefined;
  }
}
