import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../nodes";
import {ObjectOriented} from "../5_syntax/_object_oriented";
import {ReferenceType} from "../5_syntax/_reference";
import {SyntaxInput, syntaxIssue} from "../5_syntax/_syntax_input";
import {BasicTypes} from "../5_syntax/basic_types";
import {IInterfaceDefinition} from "./_interface_definition";
import {ClassAttribute} from "./class_attribute";
import {ClassConstant} from "./class_constant";

/** "INTERFACES lif DATA VALUES attr = constant", adds the references and reports names that cannot be used.
 * To be called when the components declared before the statement are known, as only those can be the start value */
export function checkDataValues(node: StatementNode, input: SyntaxInput): void {
  const values = node.findDirectExpressions(Expressions.DataValue);
  if (values.length === 0) {
    return;
  }

  const interfaceName = node.findDirectExpression(Expressions.InterfaceName)!.concatTokens();
  // undefined if it is void, or unknown, which is reported elsewhere
  const intf = input.scope.findInterfaceDefinition(interfaceName);

  const seen = new Set<ClassAttribute | ClassConstant | string>();
  for (const value of values) {
    const name = value.findDirectExpression(Expressions.AttributeName)!;
    const attribute = intf ? findAttribute(name, intf, input) : undefined;

    // an attribute can have more than one name, via the aliases of the interface
    const key = attribute ?? name.concatTokens().toUpperCase();
    if (seen.has(key)) {
      input.issues.push(syntaxIssue(input, name.getFirstToken(), `DATA VALUES, more than one value for "${name.concatTokens()}"`));
    }
    seen.add(key);

    const text = value.findFirstExpression(Expressions.TextElementString);
    if (text) {
      input.issues.push(syntaxIssue(input, text.getFirstToken(), `DATA VALUES, a text symbol is not possible`));
    }
    new BasicTypes(input).findConstantValue(value);
  }
}

/** the attribute of the interface itself, or "lif~attr" for one of an interface it includes, also via an alias */
function findAttribute(name: ExpressionNode, intf: IInterfaceDefinition, input: SyntaxInput): ClassAttribute | ClassConstant | undefined {
  const helper = new ObjectOriented(input.scope);
  const token = name.getFirstToken();
  const text = name.concatTokens();

  const found = helper.searchAttributeOrConstant(intf, text);
  if (found === undefined) {
    // it can be in an included interface that is not known
    if (helper.findInterfaces(intf).every(i => input.scope.findInterfaceDefinition(i.name) !== undefined)) {
      input.issues.push(syntaxIssue(input, token, `Attribute "${text}" not found in interface "${intf.getName()}"`));
    }
    return undefined;
  }

  if (found instanceof ClassConstant) {
    input.scope.addReference(token, found, ReferenceType.DataReadReference, input.filename);
    input.issues.push(syntaxIssue(input, token, `DATA VALUES, "${text}" is a constant, it cannot get a value`));
  } else {
    input.scope.addReference(token, found, ReferenceType.DataWriteReference, input.filename);
  }
  return found;
}
