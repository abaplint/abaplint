import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Cond} from "../expressions/cond";
import {Target} from "../expressions/target";
import {InlineData} from "../expressions/inline_data";
import {AbstractType} from "../../types/basic/_abstract_type";
import {CharacterType, DataReference, HexType, NumericType, ObjectReferenceType, StructureType, TableType, VoidType} from "../../types/basic";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {inlineAsSubstring} from "../_inline_substring";

export class MoveBoolean implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    Cond.runSyntax(node.findDirectExpression(Expressions.Cond)!, input);

    const target = node.findDirectExpression(Expressions.Target)!;
    const inline = target.findDirectExpression(Expressions.InlineData);
    if (inline && inlineAsSubstring(inline, input) === undefined) {
      InlineData.runSyntax(inline, input, VoidType.get("BooleanValueExpression"));
      return;
    }

    if (this.isBooleanLike(Target.runSyntax(target, input)) === false) {
      const message = `"${target.concatTokens()}" cannot take a truth value, its type is not Boolean-like`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    }
  }

  /** a type with a representation of true and false, eg. "c" of length 1 or "i", generic types are checked at runtime */
  private isBooleanLike(type: AbstractType | undefined): boolean {
    if (type instanceof CharacterType || type instanceof NumericType || type instanceof HexType) {
      return type.getLength() === 1;
    }
    return !(type instanceof StructureType
      || type instanceof TableType
      || type instanceof DataReference
      || type instanceof ObjectReferenceType);
  }
}
