import {INode} from "../../nodes/_inode";
import {AbstractType} from "../../types/basic/_abstract_type";
import * as Basic from "../../types/basic";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import * as Expressions from "../../2_statements/expressions";
import {Dash} from "../../1_lexer/tokens";

export class ComponentName {
  public static runSyntax(context: AbstractType | undefined, node: INode, input: SyntaxInput): AbstractType | undefined {
    if (context instanceof Basic.VoidType) {
      return context;
    }

    const nameToken = node.getFirstToken();
    const name = nameToken.getStr();

    if (context instanceof Basic.StructureType) {
      const ret = context.getComponentByName(name);
      if (ret === undefined) {
        input.issues.push(syntaxIssue(input, nameToken, "Component \"" + name + "\" not found in structure"));
        return Basic.VoidType.get(CheckSyntaxKey);
      }
      return ret;
    }

    if (context instanceof Basic.TableType && context.isWithHeader() === true) {
      const rowType = context.getRowType();
      if (rowType instanceof Basic.VoidType) {
        return context;
      } else if (name.toUpperCase() === "TABLE_LINE") {
        return rowType;
      } else if (rowType instanceof Basic.StructureType) {
        const ret = rowType.getComponentByName(name);
        if (ret === undefined) {
          input.issues.push(syntaxIssue(input, nameToken, "Component \"" + name + "\" not found in structure"));
          return Basic.VoidType.get(CheckSyntaxKey);
        }
        return ret;
      }
    }

    if (!(context instanceof Basic.UnknownType)) {
      input.issues.push(syntaxIssue(input, nameToken, "Not a structure, ComponentName, \"" + name + "\", (" + context?.constructor.name + ")"));
    }

    return Basic.VoidType.get(CheckSyntaxKey);
  }

  /**
   * component names can contain dashes, eg. "mvke-matnr" in query generated programs,
   * children[index] is a ComponentName, followed by alternating dashes and ComponentNames,
   * the longest dashed name that is a component is used
   * @returns the component type and the index of the last child of its name, undefined if no dashed name matches
   */
  public static findDashed(context: AbstractType | undefined, children: readonly INode[],
                           index: number): {type: AbstractType, last: number} | undefined {
    if (context instanceof Basic.TableType && context.isWithHeader()) {
      context = context.getRowType();
    }
    if (!(context instanceof Basic.StructureType)) {
      return undefined;
    }

    const candidates: {name: string, last: number}[] = [];
    let name = children[index].getFirstToken().getStr();
    for (let i = index + 1; i + 1 < children.length; i += 2) {
      const dash = children[i];
      const next = children[i + 1];
      const isDash = dash.get() instanceof Dash
        || (dash.get() instanceof Expressions.ArrowOrDash && dash.getFirstToken().getStr() === "-");
      if (isDash === false || !(next.get() instanceof Expressions.ComponentName)) {
        break;
      }
      name += "-" + next.getFirstToken().getStr();
      candidates.push({name, last: i + 1});
    }

    for (const candidate of candidates.reverse()) {
      const type = context.getComponentByName(candidate.name);
      if (type !== undefined) {
        return {type, last: candidate.last};
      }
    }
    return undefined;
  }

}
