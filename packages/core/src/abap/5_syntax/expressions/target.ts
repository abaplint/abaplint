import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {AbstractType} from "../../types/basic/_abstract_type";
import {UnknownType} from "../../types/basic/unknown_type";
import {INode} from "../../nodes/_inode";
import {Dash, InstanceArrow, ParenLeft} from "../../1_lexer/tokens";
import {StructureType, ObjectReferenceType, VoidType, DataReference, TableType, XStringType, StringType, GenericObjectReferenceType, CharacterType} from "../../types/basic";
import {ComponentName} from "./component_name";
import {AttributeName} from "./attribute_name";
import {FieldOffset} from "./field_offset";
import {ReferenceType} from "../_reference";
import {IdentifierMeta} from "../../types/_typed_identifier";
import {TableExpression} from "./table_expression";
import {Dereference} from "../../2_statements/expressions";
import {FieldLength} from "./field_length";
import {Cast} from "./cast";
import {checkMeInStaticMethod} from "./source_field";
import {isFieldSymbolItself, substringType} from "./_substring";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue, dataObjectBeforeStaticArrow} from "../_syntax_input";
import {LanguageVersion, Release, releaseAtLeast} from "../../../version";
import {targetReference} from "./_target_reference";

export class Target {
  /**
   * allowReadOnly: the target is passed to a parameter that is not checked statically, CALL FUNCTION IMPORTING/TABLES
   * and PERFORM CHANGING, writing to a read-only actual parameter is a runtime error only if the callee changes it
   */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, allowReadOnly = false,
                          referenceType: ReferenceType | ReferenceType[] = ReferenceType.DataWriteReference): AbstractType | undefined {

    const concat = node.concatTokens();
    if (concat.includes("-")) {
      // workaround for names with dashes
      const found = input.scope.findVariable(concat);
      if (found) {
        input.scope.addReference(node.getFirstToken(), found, referenceType, input.filename);
        return found.getType();
      }
    }

    const children = node.getChildren();
    const first = children[0];
    if (first === undefined || !(first instanceof ExpressionNode)) {
      return undefined;
    }

    let context = this.findTop(first, input, referenceType);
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
      const message = `"${first.getFirstToken().getStr()}" not found, Target`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }

    const readOnlyMessage = allowReadOnly ? undefined : this.checkReadOnly(first, children, input);
    if (readOnlyMessage !== undefined) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), readOnlyMessage));
      return VoidType.get(CheckSyntaxKey);
    }

    let currentIndex = 1;
    let afterTableExpression = false;
    while (currentIndex <= children.length) {
      const current = children[currentIndex];
      if (current === undefined) {
        break;
      }
      currentIndex++;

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
        context = ComponentName.runSyntax(context, current, input);
      } else if (current.get() instanceof Expressions.TableBody) {
        if (!(context instanceof TableType)
            && !(context instanceof VoidType)
            && !(context instanceof UnknownType)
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
        const type = Array.isArray(referenceType) ? targetReference(children, currentIndex)
          : children.length === 0 ? ReferenceType.DataWriteReference : ReferenceType.DataReadReference;
        context = AttributeName.runSyntax(context, current, input, type === ReferenceType.DataWriteReference ? referenceType : type);
      }
    }

    // the substring is checked, but the type of the whole field is returned
    let substring = context;
    const offset = node.findDirectExpression(Expressions.FieldOffset);
    if (offset) {
      if (context instanceof XStringType || context instanceof StringType) {
        const message = "xstring/string offset/length in writer position not possible";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      }
      const value = FieldOffset.runSyntax(offset, input);
      if (!isFieldSymbolItself(substring, children, children.indexOf(offset))) {
        substring = substringType(substring, value, undefined, offset, children, input);
      }
    }

    const length = node.findDirectExpression(Expressions.FieldLength);
    if (length) {
      if (context instanceof XStringType || context instanceof StringType) {
        const message = "xstring/string offset/length in writer position not possible";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      }
      const value = FieldLength.runSyntax(length, input);
      if (value === 0 || !isFieldSymbolItself(substring, children, children.indexOf(length))) {
        substring = substringType(substring, undefined, value, length, children, input);
      }
    }
    if (substring instanceof VoidType && !(context instanceof VoidType)) {
      return substring;
    } else if (context instanceof StructureType && substring instanceof CharacterType) {
      // a substring of the character-like initial part of a structure is a character field
      return substring;
    }

    return context;
  }

/////////////////////////////////

  // constants, importing parameters passed by reference and FINAL( ) variables cannot be changed,
  // the object or data a read-only reference points to can, system fields like sy-subrc can be written
  private static checkReadOnly(first: ExpressionNode, children: readonly INode[], input: SyntaxInput): string | undefined {
    if (!(first.get() instanceof Expressions.TargetField)) {
      return undefined;
    }
    const name = first.getFirstToken().getStr();
    const found = input.scope.findVariable(name);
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

  private static findTop(
    node: INode | undefined,
    input: SyntaxInput,
    referenceType: ReferenceType | ReferenceType[]): AbstractType | undefined {
    if (node === undefined) {
      return undefined;
    }

    const token = node.getFirstToken();
    const name = token.getStr();

    if (node.get() instanceof Expressions.TargetField
        || node.get() instanceof Expressions.TargetFieldSymbol) {
      const found = input.scope.findVariable(name);
      if (found && checkMeInStaticMethod(found, token, input) === true) {
        return VoidType.get(CheckSyntaxKey);
      } else if (found) {
        input.scope.addReference(token, found, referenceType, input.filename);
      }
      if (name.includes("~")) {
        const idef = input.scope.findInterfaceDefinition(name.split("~")[0]);
        if (idef) {
          input.scope.addReference(token, idef, ReferenceType.ObjectOrientedReference, input.filename);
        }
      }
      return found?.getType();
    } else if (node.get() instanceof Expressions.ClassName) {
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
    }

    return new UnknownType("unknown target type");
  }
}
