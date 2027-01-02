import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {IStructureComponent, IStructureInclude, StructureType, TableType, UnknownType, VoidType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {FieldChain} from "../expressions/field_chain";
import {findLikeStart} from "../_open_structure";
import {BasicTypes} from "../basic_types";
import {TypedIdentifier} from "../../types/_typed_identifier";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AssertError} from "../assert_error";
import {ReferenceType} from "../_reference";
import {removeEscape} from "../../4_file_information/_identifier";

export class IncludeType {
  public runSyntax(node: StatementNode, input: SyntaxInput): IStructureComponent[] | VoidType | UnknownType {
    const components: IStructureComponent[] = [];

    const iname = node.findDirectExpression(Expressions.TypeName)
      ?? node.findDirectExpression(Expressions.IncludeStructureName);
    if (iname === undefined) {
      throw new AssertError("IncludeType, unexpected node structure");
    }
    const name = iname.concatTokens();
    const isStructure = iname.get() instanceof Expressions.IncludeStructureName;

    let ityp = isStructure ? IncludeType.structureType(iname, input) : new BasicTypes(input).parseType(iname);
    if (isStructure && ityp instanceof TableType && ityp.isWithHeader()) {
      // the name is the header line
      ityp = ityp.getRowType();
    }

    // the type of the include, without the name of the group and the suffix
    const included = ityp;

    const group = node.findExpressionAfterToken("AS")?.concatTokens();
    const as = group && removeEscape(group);
    if (as && ityp instanceof StructureType) {
      ityp = new StructureType(ityp.getComponents().concat([{
        name: as,
        type: ityp,
        asInclude: true,
      }]));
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
      components.push(...IncludeType.tag(stru, {name, type: stru}));
    } else if (ityp && ityp instanceof StructureType) {
      components.push(...IncludeType.tag(ityp, {name, type: included instanceof StructureType ? included : ityp}));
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

  /** STRUCTURE takes a data object, like LIKE. A name that is no data object is looked up as a type, as a
   * structure of the dictionary can be used outside of classes */
  private static structureType(node: ExpressionNode, input: SyntaxInput): AbstractType | undefined {
    const arrow = node.getChildren()[1]?.concatTokens();
    if (arrow === "=>"
        || arrow?.startsWith("->")
        || node.getFirstChild()?.get() instanceof Expressions.SourceFieldSymbol
        || findLikeStart(node.getChildren(), input.scope).variable !== undefined) {
      return FieldChain.runSyntax(node, input, ReferenceType.DataReadReference, false, true);
    }
    return new BasicTypes(input).resolveTypeName(node);
  }

  // the included components are aligned like a substructure, one object per statement keeps two
  // includes of the same type apart
  private static tag(structure: StructureType, include: IStructureInclude): IStructureComponent[] {
    return structure.getComponents().map(c => ({...c, includes: [include, ...c.includes ?? []]}));
  }
}