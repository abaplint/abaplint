import {ExpressionNode} from "../../nodes";
import {INode} from "../../nodes/_inode";
import * as Expressions from "../../2_statements/expressions";
import {AbstractType} from "../../types/basic/_abstract_type";
import {VoidType} from "../../types/basic/void_type";
import {DataReference, ObjectReferenceType, StructureType, TableType, UnknownType} from "../../types/basic";
import {ObjectOriented} from "../_object_oriented";
import {ReferenceType} from "../_reference";
import {TypedIdentifier} from "../../types/_typed_identifier";
import {AttributeName} from "../../2_statements/expressions";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {ComponentName} from "./component_name";
import {AttributeName as AttributeNameSyntax} from "./attribute_name";
import {offsetLengthType} from "./_substring";

export class AttributeChain {
  public static runSyntax(
    inputContext: AbstractType | undefined,
    node: INode,
    input: SyntaxInput,
    type: ReferenceType[]): AbstractType | undefined {

    if (inputContext instanceof VoidType) {
      return inputContext;
    } else if (inputContext instanceof DataReference) {
      const component = AttributeNameSyntax.runSyntax(inputContext, node.getChildren()[0], input, type);
      return this.runRest(component, node, input, type);
    } else if (!(inputContext instanceof ObjectReferenceType)) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), "Not a reference(AttributeChain)"));
      return VoidType.get(CheckSyntaxKey);
    }

    const first = node.getChildren()[0];
    if (!(first.get() instanceof AttributeName)) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), "AttributeChain, unexpected first child"));
      return VoidType.get(CheckSyntaxKey);
    }

    const def = input.scope.findObjectDefinition(inputContext.getIdentifierName());
    if (def === undefined) {
      const message = "Definition for \"" + inputContext.getIdentifierName() + "\" not found in scope(AttributeChain)";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }
    const nameToken = first.getFirstToken();
    const name = nameToken.getStr();
    const helper = new ObjectOriented(input.scope);

    let context: TypedIdentifier | undefined = helper.searchAttributeName(def, name);
    if (context === undefined) {
      context = helper.searchConstantName(def, name);
    }
    if (context === undefined) {
      const message = "Attribute or constant \"" + name + "\" not found in \"" + def.getName() + "\"";
      input.issues.push(syntaxIssue(input, nameToken, message));
      return VoidType.get(CheckSyntaxKey);
    }
    for (const t of type) {
      input.scope.addReference(nameToken, context, t, input.filename);
    }

    return this.runRest(context.getType(), node, input, type);
  }

  /** the components behind a dash, "method( )-comp" or "CAST ty( ref )->*-comp", "node" is a ComponentChain and
   * "structure" the type in front of the dash */
  public static runComponents(
    structure: AbstractType | undefined,
    node: INode,
    input: SyntaxInput,
    type: ReferenceType[]): AbstractType | undefined {

    if (structure === undefined || structure instanceof VoidType || structure instanceof UnknownType) {
      return structure;
    }
    const children = node.getChildren();
    const dashed = ComponentName.findDashed(structure, children, 0);
    const component = dashed ? dashed.type : ComponentName.runSyntax(structure, children[0], input);
    return this.runRest(component, node, input, type, dashed ? dashed.last + 1 : 1);
  }

  /** what follows the first name, "contextType" is the type of the attribute or component with that name */
  private static runRest(
    contextType: AbstractType | undefined,
    node: INode,
    input: SyntaxInput,
    type: ReferenceType[],
    start = 1): AbstractType | undefined {

    const children = node.getChildren();
    for (let i = start; i < children.length; i++) {
      const child = children[i];

      if (contextType instanceof VoidType || contextType instanceof UnknownType) {
        return contextType;
      } else if (child.get() instanceof Expressions.ArrowOrDash) {
        const operator = child.getFirstToken().getStr();
        if (operator === "-" && !(contextType instanceof StructureType)) {
          input.issues.push(syntaxIssue(input, child.getFirstToken(), "AttributeChain, not a structure"));
          return VoidType.get(CheckSyntaxKey);
        } else if ((operator === "->" || operator === "=>")
            && !(contextType instanceof ObjectReferenceType)
            && !(contextType instanceof DataReference)) {
          input.issues.push(syntaxIssue(input, child.getFirstToken(), "AttributeChain, not a reference"));
          return VoidType.get(CheckSyntaxKey);
        } else if (operator === "=>") {
          input.issues.push(syntaxIssue(input, child.getFirstToken(), "AttributeChain, \"=>\" is only possible behind the name of a class or interface"));
          return VoidType.get(CheckSyntaxKey);
        }
      } else if (child.get() instanceof Expressions.ComponentName) {
        const structure = contextType instanceof DataReference ? contextType.getType() : contextType;
        const dashed = ComponentName.findDashed(structure, children, i);
        if (dashed) {
          contextType = dashed.type;
          i = dashed.last;
        } else if (contextType instanceof ObjectReferenceType || contextType instanceof DataReference) {
          contextType = AttributeNameSyntax.runSyntax(contextType, child, input, type);
        } else {
          contextType = ComponentName.runSyntax(contextType, child, input);
        }
      } else if (child.getFirstToken().getStr() === "*") {
        if (!(contextType instanceof DataReference)) {
          input.issues.push(syntaxIssue(input, child.getFirstToken(), "Not a data reference, cannot be dereferenced"));
          return VoidType.get(CheckSyntaxKey);
        }
        contextType = contextType.getType();
      } else if (child instanceof ExpressionNode && child.get() instanceof Expressions.TableExpression) {
        const message = "A table expression is not possible behind an attribute or component of a CAST, NEW or method call";
        input.issues.push(syntaxIssue(input, child.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      } else if (child.get() instanceof Expressions.TableBody) {
        contextType = this.runTableBody(contextType, child, input);
      } else if (child instanceof ExpressionNode
          && (child.get() instanceof Expressions.FieldOffset || child.get() instanceof Expressions.FieldLength)) {
        contextType = offsetLengthType(contextType, child, children, input);
      }
    }

    return contextType;
  }

  /** "[]", the body of an internal table */
  public static runTableBody(context: AbstractType | undefined, node: INode, input: SyntaxInput): AbstractType | undefined {
    if (context === undefined || context.isGeneric() || context instanceof TableType
        || context instanceof VoidType || context instanceof UnknownType) {
      return context;
    }
    input.issues.push(syntaxIssue(input, node.getFirstToken(), "\"[]\" is only possible behind an internal table"));
    return VoidType.get(CheckSyntaxKey);
  }

}
