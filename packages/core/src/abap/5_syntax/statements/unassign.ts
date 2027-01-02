import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {StatementSyntax} from "../_statement_syntax";
import {ReferenceType} from "../_reference";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {removeEscape} from "../../4_file_information/_identifier";

export class Unassign implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const target = node?.findDirectExpression(Expressions.TargetFieldSymbol);
    if (target) {
      const token = target.getFirstToken();
      // the name can contain a dash, eg. "<data-foo>"
      const name = removeEscape(target.findDirectExpression(Expressions.FieldSymbol)?.concatTokens().replace(/ /g, "") ?? token.getStr());
      const found = input.scope.findVariable(name);
      if (found === undefined) {
        const message = `"${name}" not found, Unassign`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      input.scope.addReference(token, found, ReferenceType.DataWriteReference, input.filename);
    }
  }
}