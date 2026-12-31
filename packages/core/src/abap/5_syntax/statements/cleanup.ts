import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {AnyType, DataType, ObjectReferenceType, TableType, UnknownType, VoidType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {inlineAsSubstring} from "../_inline_substring";
import {InlineData} from "../expressions/inline_data";
import {Target} from "../expressions/target";
import {Catch} from "./catch";

export class Cleanup implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const target = node.findDirectExpression(Expressions.Target);
    if (target === undefined) {
      return;
    }

    const inline = target.findDirectExpression(Expressions.InlineData);
    if (inline && inlineAsSubstring(inline, input) === undefined) {
      InlineData.runSyntax(inline, input, Catch.rootType(input));
      return;
    }

    // only a variable is possible, no writable expression and no inline field symbol
    if (target.findDirectExpression(Expressions.TableExpression)
        || target.findDirectExpression(Expressions.NewObject)
        || target.findDirectExpression(Expressions.Cast)
        || target.findDirectExpression(Expressions.InlineFS)) {
      const message = `CLEANUP INTO, "${target.concatTokens()}" is not possible as the target`;
      input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
      return;
    }

    if (this.isPossible(Target.runSyntax(target, input)) === false) {
      const message = `CLEANUP INTO, "${target.concatTokens()}" must be of type REF TO CX_ROOT`;
      input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
    }
  }

  // exactly REF TO CX_ROOT, or the generic types any and data. Unlike for CATCH, references to other classes are
  // not possible, neither to a subclass nor to OBJECT
  private isPossible(type: AbstractType | undefined): boolean {
    if (type instanceof TableType && type.isWithHeader()) {
      return this.isPossible(type.getRowType());
    } else if (type instanceof ObjectReferenceType) {
      return type.getIdentifierName().toUpperCase() === "CX_ROOT";
    }
    return type === undefined
      || type instanceof VoidType
      || type instanceof UnknownType
      || type instanceof AnyType
      || type instanceof DataType;
  }
}
