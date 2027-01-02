import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {TypedIdentifier} from "../../types/_typed_identifier";
import {DataDefinition} from "../expressions/data_definition";
import {UnknownType} from "../../types/basic/unknown_type";
import {definitionToken} from "../_dashed_variable";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {VoidType} from "../../types/basic";
import {checkReservedName} from "../_reserved_names";
import {voidIfGeneric, withStandardKey} from "../_generic_definition";
import {removeEscape} from "../../4_file_information/_identifier";

export class Data {
  public runSyntax(node: StatementNode, input: SyntaxInput): TypedIdentifier | undefined {

    const name = node.findFirstExpression(Expressions.DefinitionName);
    const dd = node.findFirstExpression(Expressions.DataDefinition);
    if (dd) {
      const id = DataDefinition.runSyntax(dd, input);
      checkReservedName(id?.getToken(), input);
      if (id && this.isOnlyDigits(id.getName()) && this.allowOnlyDigitsName(node, input) === false) {
        const message = "not possible to have a name with only digits";
        input.issues.push(syntaxIssue(input, id.getToken(), message));
        return new TypedIdentifier(id.getToken(), input.filename, VoidType.get(CheckSyntaxKey));
      }
      if (id && this.isNameTooLong(id.getName())) {
        const message = "DATA name too long, " + id.getName();
        input.issues.push(syntaxIssue(input, id.getToken(), message));
      }
      if (id === undefined) {
        return undefined;
      }
      const message = "DATA definition cannot be generic, " + name?.concatTokens();
      return voidIfGeneric(id.getToken(), id.getType(), message, node, input) ?? withStandardKey(id);
    }

    if (name) {
      if (this.isOnlyDigits(name.concatTokens()) && this.allowOnlyDigitsName(node, input) === false) {
        const message = "not possible to have a name with only digits";
        input.issues.push(syntaxIssue(input, name.getFirstToken(), message));
      }
      if (this.isNameTooLong(removeEscape(name.concatTokens()))) {
        const message = "DATA name too long, " + removeEscape(name.concatTokens());
        input.issues.push(syntaxIssue(input, name.getFirstToken(), message));
      }
      return new TypedIdentifier(definitionToken(name), input.filename, new UnknownType("data, fallback"));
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
