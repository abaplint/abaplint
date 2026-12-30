import {SyntaxInput} from "../_syntax_input";
import {Data as DataSyntax} from "../statements/data";
import {StatementNode, StructureNode, TokenNode} from "../../nodes";
import {OpenStructure} from "../_open_structure";
import {definitionToken} from "../_dashed_variable";
import {Type} from "../statements/type";
import {TypedIdentifier} from "../../types/_typed_identifier";
import {Types} from "./types";
import * as Basic from "../../types/basic";
import * as Expressions from "../../2_statements/expressions";
import * as Statements from "../../2_statements/statements";
import * as Structures from "../../3_structures/structures";
import {IncludeType} from "../statements/include_type";
import {Constant} from "../statements/constant";
import {Constants} from "./constants";
import {Ranges} from "../statements/ranges";
import {SelectOption} from "../statements/selectoption";
import {Parameter} from "../statements/parameter";

export class Data {
  public static runSyntax(node: StructureNode, input: SyntaxInput): TypedIdentifier | undefined {
    const fouth = node.getFirstChild()?.getChildren()[3];
    const isCommonPart = fouth instanceof TokenNode && fouth.concatTokens().toUpperCase() === "COMMON";
    if (isCommonPart) {
      this.runCommonPartSyntax(node, input);
      return undefined;
    }

    const name = definitionToken(node.findFirstExpression(Expressions.DefinitionName)!);
    return input.scope.declareStructure({kind: "data", name, filename: input.filename, components: []},
                                        open => this.runComponents(node, input, open));
  }

  private static runComponents(node: StructureNode, input: SyntaxInput, {name, components}: OpenStructure): TypedIdentifier {
    let table: boolean = false;
    let initialSize: number | undefined = undefined;
    const values: {[index: string]: string} = {};

    for (const c of node.getChildren()) {
      const ctyp = c.get();
      if (c instanceof StatementNode && ctyp instanceof Statements.Data) {
        const unnamedLength = c.findDirectExpression(Expressions.Integer);
        if (unnamedLength && c.findDirectExpression(Expressions.DataDefinition) === undefined) {
          components.push({name: "", type: new Basic.CharacterType(parseInt(unnamedLength.concatTokens(), 10))});
          continue;
        }
        const found = new DataSyntax().runSyntax(c, input);
        if (found) {
          components.push({name: found.getName(), type: found.getType()});
          if (found.getValue() !== undefined) {
            values[found.getName()] = found.getValue() as string;
          }
        }
      } else if (c instanceof StructureNode && ctyp instanceof Structures.Data) {
        const found = Data.runSyntax(c, input);
        if (found) {
          components.push({name: found.getName(), type: found.getType()});
        }
      } else if (c instanceof StatementNode && ctyp instanceof Statements.DataBegin) {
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
      return new TypedIdentifier(name, input.filename, new Basic.TableType(
        new Basic.StructureType(components), {withHeader: true, keyType: Basic.TableKeyType.default, initialSize}));
    } else {
      const val = Object.keys(values).length > 0 ? values : undefined;
      return new TypedIdentifier(name, input.filename, new Basic.StructureType(components), undefined, val);
    }
  }

  private static runCommonPartSyntax(node: StructureNode, input: SyntaxInput): void {
    for (const c of node.getChildren()) {
      const ctyp = c.get();
      if (c instanceof StatementNode && ctyp instanceof Statements.Data) {
        const found = new DataSyntax().runSyntax(c, input);
        if (found) {
          input.scope.addIdentifier(found);
        }
      } else if (c instanceof StructureNode && ctyp instanceof Structures.Data) {
        const found = Data.runSyntax(c, input);
        if (found) {
          input.scope.addIdentifier(found);
        }
      } else if (c instanceof StatementNode && ctyp instanceof Statements.Type) {
        const found = new Type().runSyntax(c, input);
        if (found) {
          input.scope.addType(found);
        }
      } else if (c instanceof StructureNode && ctyp instanceof Structures.Types) {
        const found = new Types().runSyntax(c, input);
        if (found) {
          input.scope.addType(found);
        }
      } else if (c instanceof StatementNode && ctyp instanceof Statements.Constant) {
        const found = new Constant().runSyntax(c, input);
        if (found) {
          input.scope.addIdentifier(found);
        }
      } else if (c instanceof StatementNode && ctyp instanceof Statements.Ranges) {
        new Ranges().runSyntax(c, input);
      } else if (c instanceof StatementNode && ctyp instanceof Statements.SelectOption) {
        new SelectOption().runSyntax(c, input);
      } else if (c instanceof StatementNode && ctyp instanceof Statements.Parameter) {
        new Parameter().runSyntax(c, input);
      } else if (c instanceof StructureNode && ctyp instanceof Structures.Constants) {
        const {type: found, values: _} = new Constants().runSyntax(c, input);
        if (found) {
          input.scope.addIdentifier(found);
        }
      }
    }
  }
}