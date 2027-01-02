import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {TypedIdentifier, IdentifierMeta} from "../../types/_typed_identifier";
import {ObjectReferenceType, VoidType} from "../../types/basic";
import {Target} from "../expressions/target";
import {IReferenceExtras, ReferenceType} from "../_reference";
import {StatementSyntax} from "../_statement_syntax";
import {InlineData} from "../expressions/inline_data";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {TypeUtils} from "../_type_utils";
import {IClassDefinition} from "../../types/_class_definition";
import {AbstractType} from "../../types/basic/_abstract_type";
import {superClassChain} from "../_super_classes";
import {removeEscape} from "../../4_file_information/_identifier";

export class Catch implements StatementSyntax {
  /** REF TO CX_ROOT, void if the class is not known */
  public static rootType(input: SyntaxInput): AbstractType {
    const root = input.scope.findClassDefinition("CX_ROOT");
    return root ? new ObjectReferenceType(root) : VoidType.get("CX_ROOT");
  }

  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const target = node.findDirectExpression(Expressions.Target);
    const inline = target?.findDirectExpression(Expressions.InlineData);
    const inlineTarget = inline ? InlineData.nameToken(inline) : undefined;
    if (inlineTarget && inlineTarget.getStr().length > 30) {
      input.issues.push(syntaxIssue(input, inlineTarget, "Inline exception name longer than 30 characters"));
    }

    const names = new Set<string>();
    for (const c of node.findDirectExpressions(Expressions.ClassName)) {
      const token = c.getFirstToken();
      const className = removeEscape(token.getStr()).toUpperCase();
      const found = input.scope.existsObject(className);
      if (found?.id) {
        input.scope.addReference(token, found.id, ReferenceType.ObjectOrientedReference, input.filename);
        const message = this.checkExceptionClass(className, input);
        if (message !== undefined) {
          input.issues.push(syntaxIssue(input, token, message));
        }
      } else if (input.scope.getDDIC().inErrorNamespace(className) === false) {
        const extra: IReferenceExtras = {ooName: className, ooType: "Void"};
        input.scope.addReference(token, undefined, ReferenceType.ObjectOrientedVoidReference, input.filename, extra);
      } else {
        const message = "CATCH, unknown class " + className;
        input.issues.push(syntaxIssue(input, token, message));
      }

      if (names.has(className)) {
        const message = "Duplicate class name in CATCH: " + className;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      names.add(className);
    }

    if (inline) {
      const token = inlineTarget;
      if (token) {
        const classNames = Array.from(names);
        const unknownClass = classNames.find(name => input.scope.findClassDefinition(name) === undefined);
        const type = unknownClass === undefined
          ? this.inlineType(classNames, input)
          : VoidType.get(unknownClass);
        const identifier = new TypedIdentifier(token, input.filename, type, [IdentifierMeta.InlineDefinition]);
        input.scope.addIdentifier(identifier);
        input.scope.addReference(token, identifier, ReferenceType.DataWriteReference, input.filename);
      }
    } else if (target) {
      const targetType = Target.runSyntax(target, input);
      if (targetType instanceof ObjectReferenceType) {
        for (const c of node.findDirectExpressions(Expressions.ClassName)) {
          const token = c.getFirstToken();
          const className = removeEscape(token.getStr()).toUpperCase();
          const found = input.scope.existsObject(className);
          if (found?.id) {
            const catchType = new ObjectReferenceType(found.id);
            if (new TypeUtils(input.scope).isAssignableStrict(catchType, targetType) === false) {
              const message = "CATCH target not compatible with " + className;
              input.issues.push(syntaxIssue(input, token, message));
              return;
            }
          }
        }
      }
    }

  }

  // the classes of a CATCH are exception classes, that is CX_ROOT or a subclass of it. A class is only
  // reported when its superclasses are known up to the last one, a chain ending in a void class is skipped
  private checkExceptionClass(name: string, input: SyntaxInput): string | undefined {
    const cls = input.scope.findClassDefinition(name);
    if (cls === undefined) {
      return input.scope.findInterfaceDefinition(name)
        ? `CATCH, ${name} is an interface, not an exception class`
        : undefined;
    }
    const chain = superClassChain(cls, input.scope);
    if (cls.getName().toUpperCase() === "CX_ROOT"
        || chain.supers.some(s => s.name === "CX_ROOT")
        || chain.complete === false) {
      return undefined;
    }
    return `CATCH, ${name} is not an exception class, it is not derived from CX_ROOT`;
  }

  // static type of an inline target: the first class, replaced by each following class that is one of its
  // super classes; any other following class makes it CX_ROOT, also when the classes share a closer super class
  private inlineType(classNames: readonly string[], input: SyntaxInput): AbstractType {
    let current = input.scope.findClassDefinition(classNames[0]);
    for (const name of classNames.slice(1)) {
      if (current === undefined) {
        break;
      }
      const next = input.scope.findClassDefinition(name);
      current = next && this.isSuperClass(next, current, input) ? next : undefined;
    }

    if (current !== undefined) {
      return new ObjectReferenceType(current);
    }
    return Catch.rootType(input);
  }

  private isSuperClass(candidate: IClassDefinition, cls: IClassDefinition, input: SyntaxInput): boolean {
    const name = candidate.getName().toUpperCase();
    return cls.getName().toUpperCase() === name
      || superClassChain(cls, input.scope).supers.some(s => s.name === name);
  }
}
