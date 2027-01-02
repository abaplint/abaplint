import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {AbstractType} from "../../types/basic/_abstract_type";
import {InlineFS} from "./inline_fs";
import {ReferenceType} from "../_reference";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {removeEscape} from "../../4_file_information/_identifier";

export class FSTarget {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, type: AbstractType | undefined): void {

    const inlinefs = node?.findDirectExpression(Expressions.InlineFS);
    if (inlinefs) {
      InlineFS.runSyntax(inlinefs, input, type);
    }

    const target = node?.findDirectExpression(Expressions.TargetFieldSymbol);
    if (target) {
      const token = target.getFirstToken();
      // the name can contain a dash, eg. "<data-foo>"
      const name = removeEscape(target.findDirectExpression(Expressions.FieldSymbol)?.concatTokens().replace(/ /g, "") ?? token.getStr());
      const found = input.scope.findVariable(name);
      if (found === undefined) {
        const message = `"${name}" not found, FSTarget`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      input.scope.addReference(token, found, ReferenceType.DataWriteReference, input.filename);
    }

  }
}