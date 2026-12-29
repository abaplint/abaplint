import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {IStructureComponent, IStructureInclude, StructureType, TableType, UnknownType, VoidType} from "../../types/basic";
import {BasicTypes} from "../basic_types";
import {TypedIdentifier} from "../../types/_typed_identifier";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AssertError} from "../assert_error";
import {ReferenceType} from "../_reference";

export class IncludeType {
  public runSyntax(node: StatementNode, input: SyntaxInput): IStructureComponent[] | VoidType | UnknownType {
    const components: IStructureComponent[] = [];

    const iname = node.findFirstExpression(Expressions.TypeName);
    if (iname === undefined) {
      throw new AssertError("IncludeType, unexpected node structure");
    }
    const firstToken = iname.getFirstToken();
    const name = firstToken.getStr();
    const isStructure = node.findDirectTokenByText("STRUCTURE") !== undefined;

    let ityp = new BasicTypes(input).parseType(iname);
    if ((ityp instanceof VoidType && isStructure) || ityp instanceof UnknownType) {
      const found = input.scope.findVariable(name);
      if (found) {
        input.scope.addReference(firstToken, found, ReferenceType.DataReadReference, input.filename);
        ityp = found.getType();
      }
    }

    const as = node.findExpressionAfterToken("AS")?.concatTokens();
    if (as && ityp instanceof StructureType) {
      ityp = new StructureType(ityp.getComponents().concat([{
        name: as,
        type: ityp,
        asInclude: true,
      }]));
    } else if (ityp instanceof TableType && isStructure) {
      ityp = ityp.getRowType();
    }
    if (ityp instanceof VoidType) {
      return ityp;
    } else if (ityp instanceof UnknownType) {
      return ityp;
    }

    if (!(ityp instanceof StructureType)) {
      const message = "not structured, " + name;
      input.issues.push(syntaxIssue(input, iname.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }

    const suffix = node.findExpressionAfterToken("SUFFIX")?.concatTokens();
    if (suffix && ityp instanceof StructureType) {
      const components: IStructureComponent[] = [];
      for (const c of ityp.getComponents()) {
        if (c.name === as) {
          components.push({...c, suffix: suffix, asInclude: c.asInclude});
          continue;
        }
        if (c.asInclude === true) {
          // a group of the included type is renamed too, and stays a group
          components.push({...c, name: c.name + suffix, suffix: (c.suffix ?? "") + suffix});
          continue;
        }
        components.push({
          name: c.name + suffix,
          type: c.type,
          includes: c.includes,
        });
      }
      ityp = new StructureType(components);
    }

    if (ityp
        && ityp instanceof TypedIdentifier
        && ityp.getType() instanceof StructureType) {
      const stru = ityp.getType() as StructureType;
      components.push(...IncludeType.tag(stru, name));
    } else if (ityp && ityp instanceof StructureType) {
      components.push(...IncludeType.tag(ityp, name));
    } else if (ityp && ityp instanceof VoidType) {
      return ityp;
    } else if (input.scope.getDDIC().inErrorNamespace(name) === false) {
      return VoidType.get(name);
    } else {
      const message = "IncludeType, type not found \"" + iname.concatTokens() + "\"";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }

    return components;
  }

  // the included components are aligned like a substructure, one object per statement keeps two
  // includes of the same type apart
  private static tag(structure: StructureType, name: string): IStructureComponent[] {
    const include: IStructureInclude = {name};
    return structure.getComponents().map(c => ({...c, includes: [include, ...c.includes ?? []]}));
  }
}