import * as Expressions from "../../2_statements/expressions";
import * as Statements from "../../2_statements/statements";
import * as Structures from "../../3_structures/structures";
import {StructureNode, StatementNode} from "../../nodes";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import * as Basic from "../../types/basic";
import {ClassData as ClassDataSyntax} from "../statements/class_data";
import {IncludeType} from "../statements/include_type";
import {OpenStructure} from "../_open_structure";
import {SyntaxInput} from "../_syntax_input";

export class ClassData {
  public runSyntax(node: StructureNode, input: SyntaxInput): TypedIdentifier | undefined {
    const name = node.findFirstExpression(Expressions.NamespaceSimpleName)!.getFirstToken();
    return input.scope.declareStructure({kind: "data", name, filename: input.filename, components: []},
                                        open => this.runComponents(node, input, open));
  }

  private runComponents(node: StructureNode, input: SyntaxInput, {name, components}: OpenStructure): TypedIdentifier {
    const values: any = {};

    for (const c of node.getChildren()) {
      const ctyp = c.get();
      if (c instanceof StatementNode && ctyp instanceof Statements.ClassData) {
        const found = new ClassDataSyntax().runSyntax(c, input);
        if (found) {
          components.push({name: found.getName(), type: found.getType()});
          values[found.getName()] = found.getValue() as string;
        }
      } else if (c instanceof StructureNode && ctyp instanceof Structures.ClassData) {
        const found = new ClassData().runSyntax(c, input);
        if (found) {
          components.push({name: found.getName(), type: found.getType()});
          values[found.getName()] = found.getValue();
        }
      } else if (c instanceof StatementNode && ctyp instanceof Statements.IncludeType) {
        const found = new IncludeType().runSyntax(c, input);
        if (found instanceof Basic.VoidType || found instanceof Basic.UnknownType) {
          return new TypedIdentifier(name, input.filename, found, [IdentifierMeta.Static]);
        }
        components.push(...found);
      }
    }

    return new TypedIdentifier(name, input.filename, new Basic.StructureType(components), [IdentifierMeta.Static], values);
  }
}
