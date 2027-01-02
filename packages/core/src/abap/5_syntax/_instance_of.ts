import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {ReferenceType} from "./_reference";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";
import {removeEscape} from "../4_file_information/_identifier";

/** IS [NOT] INSTANCE OF <class> in a Compare or ComponentCompare: the class is referenced like the one of WHEN TYPE */
export function addInstanceOfReference(node: ExpressionNode, input: SyntaxInput): void {
  const nameToken = node.findDirectExpression(Expressions.ClassName)?.getFirstToken();
  if (nameToken === undefined) {
    return;
  }
  const className = removeEscape(nameToken.getStr()).toUpperCase();
  if (className === "OBJECT") {
    // the built-in root class, nothing to reference
    return;
  }
  const found = input.scope.existsObject(className);
  if (found?.id) {
    input.scope.addReference(nameToken, found.id, ReferenceType.ObjectOrientedReference, input.filename);
  } else if (input.scope.getDDIC().inErrorNamespace(className) === false) {
    input.scope.addReference(nameToken, undefined, ReferenceType.ObjectOrientedVoidReference, input.filename,
                             {ooName: className, ooType: "Void"});
  } else {
    input.issues.push(syntaxIssue(input, nameToken, "Class " + className + " not found"));
  }
}
