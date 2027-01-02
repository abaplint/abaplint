import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {BasicTypes} from "../basic_types";
import {TypeTable} from "../expressions/type_table";
import {voidIfGeneric, withStandardKey} from "../_generic_definition";
import {TypedIdentifier, IdentifierMeta} from "../../types/_typed_identifier";
import {Integer8Type, IntegerType, NumericType, PackedType, TableType, UnknownType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {definitionToken} from "../_dashed_variable";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AssertError} from "../assert_error";
import {VoidType} from "../../types/basic";
import {removeEscape} from "../../4_file_information/_identifier";

export class Constant {
  public runSyntax(node: StatementNode, input: SyntaxInput): TypedIdentifier {
    TypeTable.checkNoReadOnly(node, "CONSTANTS", input);
    const basic = new BasicTypes(input);
    const table = node.findDirectExpression(Expressions.TypeTable);
    const found = table ? this.tableType(node, table, input) : basic.simpleType(node);
    if (found) {
      const val = table ? undefined : basic.findValue(node) ?? this.initialNumber(node, found.getType());
      basic.checkEnumValue(node, found.getType());
      const meta = [IdentifierMeta.ReadOnly, IdentifierMeta.Static];
      if (this.isOnlyDigits(found.getName()) && this.allowOnlyDigitsName(node, input) === false) {
        const message = "not possible to have a name with only digits";
        input.issues.push(syntaxIssue(input, found.getToken(), message));
        return new TypedIdentifier(found.getToken(), input.filename, VoidType.get(CheckSyntaxKey), meta, val);
      }
      if (this.isNameTooLong(found.getName())) {
        const message = "CONSTANTS name too long, " + found.getName();
        input.issues.push(syntaxIssue(input, found.getToken(), message));
      }
      return new TypedIdentifier(found.getToken(), input.filename, found.getType(), meta, val);
    }

    const fallback = node.findFirstExpression(Expressions.DefinitionName);
    if (fallback) {
      if (this.isOnlyDigits(fallback.concatTokens()) && this.allowOnlyDigitsName(node, input) === false) {
        const message = "not possible to have a name with only digits";
        input.issues.push(syntaxIssue(input, fallback.getFirstToken(), message));
      }
      if (this.isNameTooLong(removeEscape(fallback.concatTokens()))) {
        const message = "CONSTANTS name too long, " + removeEscape(fallback.concatTokens());
        input.issues.push(syntaxIssue(input, fallback.getFirstToken(), message));
      }
      return new TypedIdentifier(definitionToken(fallback), input.filename, new UnknownType("constant, fallback"));
    }

    throw new AssertError("Statement Constant: unexpected structure");
  }

  /** a table type defined in the statement, it takes only VALUE IS INITIAL */
  private tableType(node: StatementNode, table: ExpressionNode, input: SyntaxInput): TypedIdentifier | undefined {
    const values = node.concatTokens().toUpperCase().split(" VALUE IS INITIAL").length - 1;
    if (values === 0) {
      throw new Error("VALUE missing in expression");
    } else if (values > 1) {
      throw new Error("VALUE IS INITIAL can only be specified once");
    } else if (input.scope.isAnyOO() && table.findDirectTokenByText("OCCURS")) {
      throw new Error("OCCURS is not supported in the OO context");
    }

    const found = TypeTable.runSyntax(node, input);
    if (found === undefined) {
      return undefined;
    }
    const type = found.getType();
    if (type instanceof TableType && type.isWithHeader()) {
      throw new Error("CONSTANTS cannot have a header line, " + found.getName());
    }
    const message = "CONSTANTS definition cannot be generic, " + found.getName();
    return voidIfGeneric(found.getToken(), type, message, node, input) ?? withStandardKey(found);
  }

  // the value of VALUE IS INITIAL is known for the types of whole numbers
  private initialNumber(node: StatementNode, type: AbstractType): string | undefined {
    const value = node.findFirstExpression(Expressions.Value)?.concatTokens().toUpperCase();
    if (value === "VALUE IS INITIAL"
        && (type instanceof IntegerType || type instanceof Integer8Type || type instanceof NumericType
        || (type instanceof PackedType && type.getDecimals() === 0))) {
      return "0";
    }
    return undefined;
  }

  private isNameTooLong(name: string): boolean {
    return name.length > 30;
  }

  private isOnlyDigits(name: string): boolean {
    return /^[0-9]+$/.test(name);
  }

  private allowOnlyDigitsName(node: StatementNode, input: SyntaxInput): boolean {
    return input.scope.isAnyOO() === false && node.getColon() !== undefined;
  }
}
