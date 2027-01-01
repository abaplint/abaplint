import {ExpressionNode} from "../../nodes";
import {VoidType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {ReferenceType} from "../_reference";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {removeEscape} from "../../4_file_information/_identifier";

export class SourceFieldSymbol {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput): AbstractType {
    const token = node.getFirstToken();
    // the name can contain a dash, eg. "<data-foo>"
    const name = removeEscape(node.concatTokens().replace(/ /g, ""));
    const found = input.scope.findVariable(name);
    if (found === undefined) {
      const message = "\"" + name + "\" not found, SourceFieldSymbol";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }
    input.scope.addReference(token, found, ReferenceType.DataReadReference, input.filename);
    return found.getType();
  }
}