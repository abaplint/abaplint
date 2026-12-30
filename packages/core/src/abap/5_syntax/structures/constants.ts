import * as Expressions from "../../2_statements/expressions";
import * as Statements from "../../2_statements/statements";
import * as Structures from "../../3_structures/structures";
import {OpenStructure} from "../_open_structure";
import {definitionToken} from "../_dashed_variable";
import {StructureNode, StatementNode} from "../../nodes";
import {TypedIdentifier, IdentifierMeta} from "../../types/_typed_identifier";
import * as Basic from "../../types/basic";
import {Constant} from "../statements/constant";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AssertError} from "../assert_error";

export class Constants {
  public runSyntax(node: StructureNode, input: SyntaxInput):
  {type: TypedIdentifier | undefined, values: {[index: string]: string} } {

    const nameExpr = node.findFirstExpression(Expressions.DefinitionName);
    if (nameExpr === undefined) {
      throw new AssertError("Constants, structure, unexpected node");
    }
    const name = definitionToken(nameExpr);

    return input.scope.declareStructure({kind: "data", name, filename: input.filename, components: []},
                                        open => this.runComponents(node, input, open));
  }

  private runComponents(node: StructureNode, input: SyntaxInput, {name, components}: OpenStructure):
  {type: TypedIdentifier | undefined, values: {[index: string]: string} } {
    const values: any = {};
    for (const c of node.getChildren()) {
      const ctyp = c.get();
      if (c instanceof StatementNode && ctyp instanceof Statements.Constant) {
        const found = new Constant().runSyntax(c, input);
        Constants.checkComponentName(found, input);
        if (found) {
          components.push({name: found.getName(), type: found.getType()});
          values[found.getName()] = found.getValue();
        }
      } else if (c instanceof StructureNode && ctyp instanceof Structures.Constants) {
        const {type: found, values: val} = new Constants().runSyntax(c, input);
        Constants.checkComponentName(found, input);
        if (found) {
          components.push({name: found.getName(), type: found.getType()});
          values[found.getName()] = val;
        }
      }
    }

    if (components.length === 0) {
      return {type: undefined, values};
    }

    const type = new TypedIdentifier(name, input.filename,
                                     new Basic.StructureType(components),
                                     [IdentifierMeta.ReadOnly, IdentifierMeta.Static], values);
    return {type, values};
  }

  /** the system reads SPACE as the built-in constant inside a structure of constants in
   *  the OO context: "space" is not supported as a constant within structures, and the
   *  compilation stops with "," expected */
  private static checkComponentName(found: TypedIdentifier | undefined, input: SyntaxInput) {
    if (found?.getName().toUpperCase() === "SPACE" && input.scope.isAnyOO()) {
      const message = "\"SPACE\" is not supported as a component of a structure of constants in the OO context";
      input.issues.push(syntaxIssue(input, found.getToken(), message));
    }
  }
}
