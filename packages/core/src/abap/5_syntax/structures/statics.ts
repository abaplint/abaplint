import * as Expressions from "../../2_statements/expressions";
import * as Statements from "../../2_statements/statements";
import * as Structures from "../../3_structures/structures";
import {StatementNode, StructureNode} from "../../nodes";
import {OpenStructure} from "../_open_structure";
import {definitionToken} from "../_dashed_variable";
import {TypedIdentifier} from "../../types/_typed_identifier";
import * as Basic from "../../types/basic";
import {Static} from "../statements/static";
import {IncludeType} from "../statements/include_type";
import {SyntaxInput} from "../_syntax_input";

// todo, this is much like DATA, refactor?
export class Statics {
  public runSyntax(node: StructureNode, input: SyntaxInput): TypedIdentifier | undefined {
    const name = definitionToken(node.findFirstExpression(Expressions.DefinitionName)!);
    return input.scope.declareStructure({kind: "data", name, filename: input.filename, components: []},
                                        open => this.runComponents(node, input, open));
  }

  private runComponents(node: StructureNode, input: SyntaxInput, {name, components}: OpenStructure): TypedIdentifier {
    let table: boolean = false;
    let initialSize: number | undefined = undefined;
    for (const c of node.getChildren()) {
      const ctyp = c.get();
      if (c instanceof StatementNode && ctyp instanceof Statements.Static) {
        const found = new Static().runSyntax(c, input);
        if (found) {
          components.push({name: found.getName(), type: found.getType()});
        }
      } else if (c instanceof StructureNode && ctyp instanceof Structures.Statics) {
        const found = new Statics().runSyntax(c, input);
        if (found) {
          components.push({name: found.getName(), type: found.getType()});
        }
      } else if (c instanceof StatementNode && ctyp instanceof Statements.StaticBegin) {
        if (c.findDirectTokenByText("OCCURS")) {
          table = true;
          const size = c.findExpressionAfterToken("OCCURS");
          if (size?.get() instanceof Expressions.Integer) {
            initialSize = parseInt(size.concatTokens(), 10);
          }
        }
      } else if (c instanceof StatementNode && ctyp instanceof Statements.IncludeType) {
        // INCLUDES
        const found = new IncludeType().runSyntax(c, input);
        if (found instanceof Basic.VoidType) {
          if (table === true) {
            const ttyp = new Basic.TableType(found, {withHeader: true, keyType: Basic.TableKeyType.default, initialSize});
            return new TypedIdentifier(name, input.filename, ttyp);
          } else {
            return new TypedIdentifier(name, input.filename, found);
          }
        } else if (found instanceof Basic.UnknownType) {
          return new TypedIdentifier(name, input.filename, found);
        }

        for (const c of found) {
          components.push(c);
        }
      }
    }

    if (table === true) {
      const ttyp = new Basic.TableType(new Basic.StructureType(components),
                                       {withHeader: true, keyType: Basic.TableKeyType.default, initialSize});
      return new TypedIdentifier(name, input.filename, ttyp);
    } else {
      return new TypedIdentifier(name, input.filename, new Basic.StructureType(components));
    }
  }
}