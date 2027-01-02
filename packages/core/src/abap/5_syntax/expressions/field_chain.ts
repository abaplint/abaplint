import {ExpressionNode} from "../../nodes";
import {AbstractType} from "../../types/basic/_abstract_type";
import {INode} from "../../nodes/_inode";
import * as Expressions from "../../2_statements/expressions";
import {Dash, DashW, InstanceArrow, ParenLeft, Plus} from "../../1_lexer/tokens";
import {StructureType, ObjectReferenceType, VoidType, DataReference, TableType, UnknownType, GenericObjectReferenceType,
  IntegerType} from "../../types/basic";
import {ComponentName} from "./component_name";
import {AttributeName} from "./attribute_name";
import {ReferenceType} from "../_reference";
import {TableExpression} from "./table_expression";
import {findLikeStart, findOpenAttribute} from "../_open_structure";
import {findChainStart} from "../_dashed_variable";
import {Dereference as DereferenceExpression} from "../../2_statements/expressions";
import {Dereference} from "./dereference";
import {SourceFieldSymbol} from "./source_field_symbol";
import {SourceField} from "./source_field";
import {offsetLengthType} from "./_substring";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue, dataObjectBeforeStaticArrow} from "../_syntax_input";
import {LanguageVersion, Release, releaseAtLeast} from "../../../version";
import {removeEscape} from "../../4_file_information/_identifier";

export class FieldChain {
  private static readonly substrings = new WeakMap<ExpressionNode, AbstractType>();

  /** the type of the whole field the offset or length at the end of the chain belongs to, as found by runSyntax, undefined
   * for a chain without an offset or length, or if the offset or length is reported as an error */
  public static fieldOfSubstring(node: ExpressionNode): AbstractType | undefined {
    return this.substrings.get(node);
  }

  /** isDeclaration: the chain is part of a declaration, eg. behind LIKE, see findLikeStart */
  public static runSyntax(
    node: ExpressionNode,
    input: SyntaxInput,
    refType?: ReferenceType | ReferenceType[] | undefined,
    allowGenericDeference = false,
    isDeclaration = false): AbstractType | undefined {

    const extractField = this.extractField(node, input);
    if (extractField !== undefined) {
      return extractField;
    }

    let context: AbstractType | undefined;
    const children = node.getChildren();
    // the name of the variable can contain dashes, eg. "sy-repid"
    const findStart = isDeclaration ? findLikeStart : findChainStart;
    const start = children[0].get() instanceof Expressions.SourceField ? findStart(children, input.scope) : undefined;
    const first = start?.next ?? 1;
    if (start?.variable && (first > 1 || start.notInScope === true)) {
      context = start.variable.getType();
      if (refType) {
        input.scope.addReference(node.getFirstToken(), start.variable, refType, input.filename);
      }
    } else {
      context = this.findTop(children[0], input, refType);
    }

    if (TableExpression.checkOffsetAfter(input, children)) {
      return VoidType.get(CheckSyntaxKey);
    }

    let prev = children.slice(0, first).map(c => c.concatTokens()).join("");
    let afterTableExpression = false;
    let whole: AbstractType | undefined = undefined;
    for (let i = first; i < children.length; i++) {
      const current = children[i];
      if (current === undefined) {
        break;
      }

      if (current.get() instanceof DashW) {
        const message = "Ending with dash";
        input.issues.push(syntaxIssue(input, current.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      } else if (current.get() instanceof Dash) {
        if (context instanceof UnknownType) {
          return VoidType.get(CheckSyntaxKey);
        } else if (!(context instanceof StructureType)
            && !(context instanceof TableType && context.isWithHeader())
            && !(context instanceof VoidType)) {
          if (context instanceof TableType && context.isWithHeader() === false) {
            let contextName = "";
            for (let j = 0; j < i; j++) {
              contextName += children[j].concatTokens();
            }
            if (input.scope.isAllowHeaderUse(contextName)) {
              // FOR ALL ENTRIES workaround
              context = context.getRowType();
              if (!(context instanceof StructureType) && !(context instanceof VoidType)) {
                context = new StructureType([{name: "TABLE_LINE", type: context}]);
              }
            } else {
              const message = "Table without header, cannot access fields, " + contextName;
              input.issues.push(syntaxIssue(input, current.getFirstToken(), message));
              return VoidType.get(CheckSyntaxKey);
            }
          } else {
            const message = prev.toUpperCase() + " is not structured (" + context?.constructor.name + ")";
            input.issues.push(syntaxIssue(input, current.getFirstToken(), message));
            return VoidType.get(CheckSyntaxKey);
          }
        }
      } else if (current.get() instanceof InstanceArrow) {
        if (afterTableExpression && TableExpression.checkArrowAfter(input, current.getFirstToken())) {
          return VoidType.get(CheckSyntaxKey);
        }
        if (context instanceof GenericObjectReferenceType && children[i + 1]?.get() instanceof ParenLeft) {
          // dynamic attribute, oref->(name), the attribute is resolved at runtime
          context = VoidType.get(CheckSyntaxKey);
        } else if (!(context instanceof ObjectReferenceType)
            && !(context instanceof DataReference)
            && !(context instanceof VoidType)) {
          const message = "Not an object reference, field chain";
          input.issues.push(syntaxIssue(input, current.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
      } else if (current.get() instanceof DereferenceExpression) {
        context = Dereference.runSyntax(current, context, input);
        if (allowGenericDeference === false
            && context?.isGeneric() === true
            && !releaseAtLeast(input.scope.getRelease(), Release.v756)
            && input.scope.getLanguageVersion() !== LanguageVersion.Cloud
            && !input.scope.getOpenABAP()) {
          throw new Error("A generic reference cannot be dereferenced");
        }
      } else if (current.get() instanceof Expressions.ComponentName) {
        if (context instanceof TableType && context.isWithHeader()) {
          context = context.getRowType();
        }
        const dashed = ComponentName.findDashed(context, children, i);
        if (dashed) {
          context = dashed.type;
          i = dashed.last;
        } else {
          context = ComponentName.runSyntax(context, current, input);
        }
      } else if (current instanceof ExpressionNode
          && current.get() instanceof Expressions.TableExpression) {
        if (!(context instanceof TableType) && !(context instanceof VoidType) && !(context instanceof UnknownType)) {
          const message = "Table expression, expected table";
          input.issues.push(syntaxIssue(input, current.getFirstToken(), message));
          return VoidType.get(CheckSyntaxKey);
        }
        TableExpression.runSyntax(current, input, context);
        afterTableExpression = true;
        if (!(context instanceof VoidType) && !(context instanceof UnknownType)) {
          context = context.getRowType();
        }
      } else if (current.get() instanceof Expressions.TableBody && context instanceof TableType) {
        context = new TableType(context.getRowType(), {...context.getOptions(), withHeader: false});
      } else if (current.get() instanceof Expressions.AttributeName) {
        const open = findOpenAttribute(context, children, i, input.scope);
        if (open) {
          input.scope.addReference(current.getFirstToken(), open, refType, input.filename);
          context = open.getType();
        } else {
          context = AttributeName.runSyntax(context, current, input, refType);
        }
      } else if ((current.get() instanceof Expressions.FieldOffset || current.get() instanceof Expressions.FieldLength)
          && current instanceof ExpressionNode) {
        whole = whole ?? context;
        context = offsetLengthType(context, current, children, input);
      } else if (current instanceof ExpressionNode
          && (current.get() instanceof Expressions.FieldChain || current.get() instanceof Expressions.Constant)) {
        // the name in parentheses, "struct-(name)", the component is found at runtime
        if (current.get() instanceof Expressions.FieldChain) {
          FieldChain.runSyntax(current, input, ReferenceType.DataReadReference);
        }
        context = VoidType.get(CheckSyntaxKey);
      }

      prev = current.concatTokens();
    }

    if (whole !== undefined && !(context instanceof VoidType)) {
      this.substrings.set(node, whole);
    }

    return context;
  }

  ////////////////

  // In a LOOP over the extract dataset, "sum(field)" and "cnt(field)" without an offset are the fields the
  // extract dataset has for the field at the control level: "sum" the total, it has the type of the field,
  // "cnt" the number of different values, type i. This also applies when a data object named "sum" or "cnt"
  // exists, outside of such a LOOP it is a substring of that data object. Returns undefined for any other chain
  private static extractField(node: ExpressionNode, input: SyntaxInput): AbstractType | undefined {
    if (input.inExtractLoop !== true) {
      return undefined;
    }
    const children = node.getChildren();
    const [name, length] = children;
    const upper = name?.getFirstToken().getStr().toUpperCase();
    if (children.length !== 2
        || !(name.get() instanceof Expressions.SourceField)
        || (upper !== "SUM" && upper !== "CNT")
        || !(length instanceof ExpressionNode)
        || !(length.get() instanceof Expressions.FieldLength)
        || length.getChildren().some(c => c.get() instanceof Plus)) {
      return undefined;
    }
    const field = length.findDirectExpression(Expressions.SimpleFieldChain2);
    if (field === undefined) {
      return undefined;
    }
    const type = FieldChain.runSyntax(field, input, ReferenceType.DataReadReference);
    return upper === "CNT" ? IntegerType.get() : type;
  }

  private static findTop(
    node: INode | undefined,
    input: SyntaxInput,
    type: ReferenceType | ReferenceType[] | undefined): AbstractType | undefined {

    if (node === undefined) {
      return undefined;
    }

    if (node instanceof ExpressionNode
        && node.get() instanceof Expressions.SourceFieldSymbol) {
      return SourceFieldSymbol.runSyntax(node, input);
    } else if (node instanceof ExpressionNode
        && node.get() instanceof Expressions.SourceField) {
      return SourceField.runSyntax(node, input, type);
    } else if (node instanceof ExpressionNode
        && node.get() instanceof Expressions.Field) {
      return SourceField.runSyntax(node, input, type);
    } else if (node.get() instanceof Expressions.ClassName) {
      const classTok = node.getFirstToken();
      const classNam = removeEscape(classTok.getStr());
      if (classNam.toUpperCase() === "OBJECT") {
        return new GenericObjectReferenceType();
      }
      const found = input.scope.existsObject(classNam);
      if (found?.id) {
        input.scope.addReference(classTok, found.id, ReferenceType.ObjectOrientedReference, input.filename);
        return new ObjectReferenceType(found.id);
      } else if (dataObjectBeforeStaticArrow(input, classTok)) {
        return VoidType.get(CheckSyntaxKey);
      } else if (input.scope.getDDIC().inErrorNamespace(classNam) === false) {
        input.scope.addReference(classTok, undefined,
                                 ReferenceType.ObjectOrientedVoidReference, input.filename, {ooName: classNam.toUpperCase()});
        return VoidType.get(classNam);
      } else {
        const message = "Unknown class " + classNam;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return VoidType.get(CheckSyntaxKey);
      }
    }

    return undefined;
  }

}
