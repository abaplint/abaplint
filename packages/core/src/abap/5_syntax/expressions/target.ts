import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {AbstractType} from "../../types/basic/_abstract_type";
import {UnknownType} from "../../types/basic/unknown_type";
import {INode} from "../../nodes/_inode";
import {Dash, InstanceArrow, ParenLeft} from "../../1_lexer/tokens";
import {StructureType, ObjectReferenceType, VoidType, DataReference, TableType, XStringType, StringType, GenericObjectReferenceType, CharacterType} from "../../types/basic";
import {ComponentName} from "./component_name";
import {AttributeName} from "./attribute_name";
import {ReferenceType} from "../_reference";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import {TableExpression} from "./table_expression";
import {findChainStart} from "../_dashed_variable";
import {FieldChain} from "./field_chain";
import {Dereference} from "../../2_statements/expressions";
import {Cast} from "./cast";
import {NewObject} from "./new_object";
import {checkMeInStaticMethod} from "./source_field";
import {offsetLengthType} from "./_substring";
import {inlineAsSubstring} from "../_inline_substring";
import {ObjectOriented} from "../_object_oriented";
import {ClassConstant} from "../../types/class_constant";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue, dataObjectBeforeStaticArrow} from "../_syntax_input";
import {LanguageVersion, Release, releaseAtLeast} from "../../../version";
import {removeEscape} from "../../4_file_information/_identifier";

/** which read-only targets are accepted,
 * "variables": a constant, FINAL( ) variable or importing parameter, but not an attribute or constant behind "->" or "=>",
 * "all": also these, for CALL FUNCTION TABLES */
export type AllowReadOnly = "none" | "variables" | "all";

export class Target {
  private static readonly substrings = new WeakMap<ExpressionNode, {field: AbstractType, substring: AbstractType}>();

  /** the type of the substring the target with an offset or length, "x4(2)", stands for, as found by runSyntax, which
   * returns the type of the whole field */
  public static substringType(node: ExpressionNode): AbstractType | undefined {
    return this.substrings.get(node)?.substring;
  }

  /** the type of the whole field the offset or length of the target belongs to, as found by runSyntax, undefined for a
   * target without an offset or length. For a structure runSyntax can return the type of the substring instead */
  public static fieldOfSubstring(node: ExpressionNode): AbstractType | undefined {
    return this.substrings.get(node)?.field;
  }

  /**
   * allowReadOnly: the target is passed to a parameter that is not checked statically, CALL FUNCTION IMPORTING/TABLES
   * and PERFORM CHANGING, writing to a read-only actual parameter is a runtime error only if the callee changes it,
   * attributes and constants behind "->" or "=>" are accepted by TABLES only
   */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, allowReadOnly: AllowReadOnly = "none"): AbstractType | undefined {

    const inline = node.findDirectExpression(Expressions.InlineData);
    const reread = inline ? inlineAsSubstring(inline, input) : undefined;
    if (reread) {
      return this.runSyntax(reread, input, allowReadOnly);
    }

    const children = node.getChildren();
    const first = children[0];
    if (first === undefined || !(first instanceof ExpressionNode)) {
      return undefined;
    }

    const top: {variable?: TypedIdentifier} = {};
    // the name of the variable can contain dashes
    const start = first.get() instanceof Expressions.TargetField ? findChainStart(children, input.scope) : undefined;
    let currentIndex = start?.next ?? 1;
    let context: AbstractType | undefined;
    if (start?.variable && currentIndex > 1) {
      top.variable = start.variable;
      context = start.variable.getType();
      input.scope.addReference(first.getFirstToken(), start.variable, ReferenceType.DataWriteReference, input.filename);
    } else {
      context = this.findTop(first, input, top);
    }
    if (context === undefined) {
      // before 7.57 "FINAL(x)" parses as field "final" with length "x", if no such field exists it was meant as inline FINAL( )
      if (first.getFirstToken().getStr().toUpperCase() === "FINAL"
          && node.findDirectExpression(Expressions.FieldLength) !== undefined
          && !releaseAtLeast(input.scope.getRelease(), Release.v757)
          && !input.scope.getOpenABAP()) {
        const message = "Inline declaration FINAL( ) requires 7.57";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      }
      const message = `"${removeEscape(first.getFirstToken().getStr())}" not found, Target`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }

    const readOnlyMessage = allowReadOnly !== "none" ? undefined : this.checkReadOnly(first, children, top.variable);
    if (readOnlyMessage !== undefined) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), readOnlyMessage));
      return VoidType.get(CheckSyntaxKey);
    }

    if (TableExpression.checkOffsetAfter(input, children)) {
      return VoidType.get(CheckSyntaxKey);
    }

    let afterTableExpression = false;
    // the attribute that is written, undefined behind a further "->", which leads to another object or data object
    let readOnlyAttribute: {node: INode, message: string} | undefined = undefined;
    while (currentIndex <= children.length) {
      const current = children[currentIndex];
      if (current === undefined) {
        break;
      }
      currentIndex++;

      if (current.get() instanceof InstanceArrow || current.get() instanceof Dereference) {
        readOnlyAttribute = undefined;
      }

      if (current.get() instanceof Dash) {
        if (context instanceof UnknownType) {
          return VoidType.get(CheckSyntaxKey);
        } else if (context instanceof TableType && context.isWithHeader() && context.getRowType() instanceof UnknownType) {
          return VoidType.get(CheckSyntaxKey);
        } else if (context instanceof TableType && context.isWithHeader() && context.getRowType() instanceof VoidType) {
          return context.getRowType();
        } else if (!(context instanceof StructureType)
            && !(context instanceof TableType && context.isWithHeader() && context.getRowType() instanceof StructureType)
            && !(context instanceof VoidType)) {
          const message = "Not a structure, target, " + context?.constructor.name + ", " + current.concatTokens();
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
      } else if (current.get() instanceof InstanceArrow) {
        if (afterTableExpression && TableExpression.checkArrowAfter(input, current.getFirstToken())) {
          return VoidType.get(CheckSyntaxKey);
        }
        if (context instanceof GenericObjectReferenceType && children[currentIndex]?.get() instanceof ParenLeft) {
          // dynamic attribute, oref->(name), the attribute is resolved at runtime
          context = VoidType.get(CheckSyntaxKey);
        } else if (!(context instanceof ObjectReferenceType)
            && !(context instanceof DataReference)
            && !(context instanceof VoidType)) {
          const message = "Not an object reference, target";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
      } else if (current.get() instanceof Dereference) {
        if (!(context instanceof DataReference) && !(context instanceof VoidType)) {
          const message = "Not an object reference, target";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }

        if (!(context instanceof VoidType)) {
          context = context.getType();
        }
        if (context?.isGeneric() === true
            && !releaseAtLeast(input.scope.getRelease(), Release.v756)
            && input.scope.getLanguageVersion() !== LanguageVersion.Cloud
            && !input.scope.getOpenABAP()) {
          throw new Error("A generic reference cannot be dereferenced");
        }
      } else if (current.get() instanceof Expressions.ComponentName) {
        const dashed = ComponentName.findDashed(context, children, currentIndex - 1);
        if (dashed) {
          context = dashed.type;
          currentIndex = dashed.last + 1;
        } else {
          context = ComponentName.runSyntax(context, current, input);
        }
      } else if (current.get() instanceof Expressions.TableBody) {
        if (!(context instanceof TableType)
            && !(context instanceof VoidType)
            && !(context instanceof UnknownType)) {
          const message = `Not an internal table, "${node.concatTokens()}"`;
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
        if (context instanceof TableType && context.isWithHeader()) {
          context = new TableType(context.getRowType(), {...context.getOptions(), withHeader: false});
        }
      } else if (current instanceof ExpressionNode
          && current.get() instanceof Expressions.TableExpression) {
        if (!(context instanceof TableType) && !(context instanceof VoidType) && !(context instanceof UnknownType)) {
          const message = "Table expression, expected table";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
        TableExpression.runSyntax(current, input, context);
        afterTableExpression = true;
        if (!(context instanceof VoidType) && !(context instanceof UnknownType)) {
          context = context.getRowType();
        }
      } else if (current.get() instanceof Expressions.AttributeName) {
        const type = children.length === 0 ? ReferenceType.DataWriteReference : ReferenceType.DataReadReference;
        const before = context;
        context = AttributeName.runSyntax(before, current, input, type);
        const message = this.checkReadOnlyAttribute(before, current, input);
        readOnlyAttribute = message === undefined ? undefined : {node: current, message};
      } else if (current instanceof ExpressionNode
          && (current.get() instanceof Expressions.FieldChain || current.get() instanceof Expressions.Constant)) {
        // the name in parentheses, "struct-(name)", the component is found at runtime
        if (current.get() instanceof Expressions.FieldChain) {
          FieldChain.runSyntax(current, input, ReferenceType.DataReadReference);
        }
        context = VoidType.get(CheckSyntaxKey);
      }
    }

    // an attribute that is not found or not visible is already reported
    if (readOnlyAttribute !== undefined && allowReadOnly !== "all"
        && !(context instanceof VoidType && context.getVoided() === CheckSyntaxKey)) {
      input.issues.push(syntaxIssue(input, readOnlyAttribute.node.getFirstToken(), readOnlyAttribute.message));
      return VoidType.get(CheckSyntaxKey);
    }

    return this.runOffsetLength(node, context, input);
  }

/////////////////////////////////

  // checks the offset and length of the target, "context" is the type of the whole field
  private static runOffsetLength(node: ExpressionNode, context: AbstractType | undefined, input: SyntaxInput): AbstractType | undefined {
    const children = node.getChildren();
    // the substring is checked, but the type of the whole field is returned
    let substring = context;
    const parts = [node.findDirectExpression(Expressions.FieldOffset), node.findDirectExpression(Expressions.FieldLength)]
      .filter(p => p !== undefined);
    if (parts.length > 0 && (context instanceof XStringType || context instanceof StringType)) {
      const message = "xstring/string offset/length in writer position not possible";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }
    for (const part of parts) {
      substring = offsetLengthType(substring, part, children, input);
    }
    if (parts.length > 0 && context !== undefined && substring !== undefined) {
      this.substrings.set(node, {field: context, substring});
    }
    if (substring instanceof VoidType && !(context instanceof VoidType)) {
      return substring;
    } else if (context instanceof StructureType && substring instanceof CharacterType) {
      // a substring of the character-like initial part of a structure is a character field
      return substring;
    }

    return context;
  }

  // constants, importing parameters passed by reference and FINAL( ) variables cannot be changed,
  // the object or data a read-only reference points to can, system fields like sy-subrc can be written
  // found: the variable of the first name, as looked up by findTop
  private static checkReadOnly(first: ExpressionNode, children: readonly INode[], found: TypedIdentifier | undefined): string | undefined {
    if (!(first.get() instanceof Expressions.TargetField)) {
      return undefined;
    }
    const name = found?.getName();
    const meta = found?.getMeta() ?? [];
    if (found === undefined
        || meta.includes(IdentifierMeta.ReadOnly) === false
        || (meta.includes(IdentifierMeta.BuiltIn) && found.getValue() === undefined)) {
      return undefined;
    }
    if (children.some(c => c.get() instanceof InstanceArrow || c.get() instanceof Dereference)) {
      return undefined;
    }
    return `"${name}" cannot be modified, it is readonly`;
  }

  // a constant cannot be changed at all, a READ-ONLY attribute only by its class, subclasses and friends
  private static checkReadOnlyAttribute(context: AbstractType | undefined, node: INode, input: SyntaxInput): string | undefined {
    if (!(context instanceof ObjectReferenceType)) {
      return undefined;
    }
    const def = input.scope.findObjectDefinition(context.getIdentifierName());
    if (def === undefined) {
      return undefined;
    }
    const name = node.getFirstToken().getStr();
    const helper = new ObjectOriented(input.scope);
    const found = helper.searchAttributeName(def, name) ?? helper.searchConstantName(def, name);
    if (found instanceof ClassConstant) {
      return `"${name}" cannot be modified, it is readonly`;
    } else if (found?.getMeta().includes(IdentifierMeta.AttributeReadOnly)
        && helper.canChangeReadOnly(def, input.scope.getEnclosingClassName()) === false) {
      return `"${name}" cannot be modified, it is readonly outside of its class`;
    }
    return undefined;
  }

  // top.variable is set to the variable found for a TargetField or TargetFieldSymbol
  private static findTop(node: INode | undefined, input: SyntaxInput, top: {variable?: TypedIdentifier}): AbstractType | undefined {
    if (node === undefined) {
      return undefined;
    }

    const token = node.getFirstToken();
    let name = token.getStr();
    if (node.get() instanceof Expressions.TargetFieldSymbol && node instanceof ExpressionNode) {
      // the name can contain a dash, eg. "<data-foo>"
      name = node.findDirectExpression(Expressions.FieldSymbol)?.concatTokens().replace(/ /g, "") ?? name;
    }

    if (node.get() instanceof Expressions.TargetField
        || node.get() instanceof Expressions.TargetFieldSymbol) {
      const found = input.scope.findVariable(name);
      top.variable = found;
      if (found && checkMeInStaticMethod(found, token, input) === true) {
        return VoidType.get(CheckSyntaxKey);
      } else if (found) {
        input.scope.addReference(token, found, ReferenceType.DataWriteReference, input.filename);
      }
      if (name.includes("~")) {
        const idef = input.scope.findInterfaceDefinition(name.split("~")[0]);
        if (idef) {
          input.scope.addReference(token, idef, ReferenceType.ObjectOrientedReference, input.filename);
        }
      }
      return found?.getType();
    } else if (node.get() instanceof Expressions.ClassName) {
      name = removeEscape(name);
      const found = input.scope.findObjectDefinition(name);
      if (found) {
        input.scope.addReference(token, found, ReferenceType.ObjectOrientedReference, input.filename);
        return new ObjectReferenceType(found);
      } else if (dataObjectBeforeStaticArrow(input, token)) {
        return VoidType.get(CheckSyntaxKey);
      } else if (input.scope.getDDIC().inErrorNamespace(name) === false) {
        input.scope.addReference(token, undefined, ReferenceType.ObjectOrientedVoidReference, input.filename, {ooName: name, ooType: "CLAS"});
        return VoidType.get(name);
      } else {
        return new UnknownType(name + " unknown, Target");
      }
    } else if (node.get() instanceof Expressions.Cast && node instanceof ExpressionNode) {
      const ret = Cast.runSyntax(node, input, undefined);
      if (ret instanceof UnknownType) {
        const message = "CAST, uknown type";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      }
      return ret;
    } else if (node.get() instanceof Expressions.NewObject && node instanceof ExpressionNode) {
      // NEW lcl( )->attr = 1, the attribute of the new instance is written
      if (node.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() === "#") {
        const message = "NewObject, no type for # in front of ->";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      }
      return NewObject.runSyntax(node, input, undefined);
    }

    return new UnknownType("unknown target type");
  }
}
