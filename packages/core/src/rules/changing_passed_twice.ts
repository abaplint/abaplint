import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";
import {IObject} from "../objects/_iobject";
import {ABAPObject} from "../objects/_abap_object";
import {IRegistry} from "../_iregistry";
import {VirtualPosition} from "../virtual_position";
import * as Expressions from "../abap/2_statements/expressions";
import {InstanceArrow} from "../abap/1_lexer/tokens";
import {ExpressionNode, TokenNode} from "../abap/nodes";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ABAPFile} from "../abap/abap_file";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {DataReference, StructureType, TableType} from "../abap/types/basic";
import {IdentifierMeta, TypedIdentifier} from "../abap/types/_typed_identifier";
import {IActualParameter, methodCalls} from "./_actual_parameters";
import {identicalTypes} from "./_procedure_analysis";
import {chainType, methodReferences, positionKey, typedIdentifierAt} from "./_type_lookup";

export class ChangingPassedTwiceConf extends BasicRuleConfig {
  /** Also report arguments that can be a part of what is passed to CHANGING, if it is not known until runtime,
   * eg. for field symbols and data references. This can report calls that are fine. */
  public reportPossible: boolean = false;
}

enum StepKind {
  Component,
  /** a table expression */
  Row,
  /** to the data a data reference points to */
  Dereference,
  /** to the attributes of an object */
  Object,
  /** a name that is given at runtime */
  Dynamic,
}

interface IStep {
  kind: StepKind;
  name: string;
}

/** Where the data of an argument is, starting from a variable */
interface ILocation {
  text: string;
  root: string;
  steps: IStep[];
  /** reached by a field symbol or a data reference, so it can be a part of another variable */
  indirect: boolean;
  /** first and last position of a substring, if these are literals */
  range: [number, number] | undefined;
  /** the type of the argument, or of the parameter if the first one is not known */
  type: AbstractType;
  generic: boolean;
}

enum Overlap {
  None,
  Possible,
  Certain,
}

export class ChangingPassedTwice implements IRule {
  private reg: IRegistry;
  private conf = new ChangingPassedTwiceConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "changing_passed_twice",
      title: "Argument is a part of what is passed to CHANGING",
      shortDescription: `Reports arguments passed by reference that are a part of what is passed to CHANGING in the same call`,
      extendedInformation: `Parameters are passed by reference by default. If the same data is also passed to a CHANGING parameter, it
changes while the method runs. In the bad example, the method adds the bonus twice, and a bonus of 5 becomes 20 instead of 15.

Reported are method calls with the same variable, or one a part of the other, \`ls_order-bonus\` and \`ls_order\`.
Different components are fine.

With the option \`reportPossible\`, calls are also reported if it is not known until runtime whether the arguments overlap,
1. a field symbol or a dereferenced data reference on either side, if the type of one argument occurs in the type of the other
2. the same with a generic type, such as \`any\`, as it can be anything
3. rows or substrings of the same variable, if an index, key or offset is not a number, \`lt_items[ 1 ]\` and \`lt_items[ lv_index ]\`

This can report calls that are fine, as the rule does not know what the field symbol or reference points to.
Fix: copy the argument to a variable, and pass the variable.

Not reported: parameters defined with VALUE( ), constants, and the results of methods and expressions, as these are copies.
The rule does not find arguments that are attributes of an object, if the method changes the attribute itself.

Two object references can point to the same object, but this is not reported, eg. \`lo_first->ms_order-bonus\` and
\`lo_second->ms_order\`, or \`lo_first->ms_order-bonus\` and \`ms_order\`. Calls without CHANGING are not checked, also if the same
variable is passed to an IMPORTING and an EXPORTING parameter of the method.

An IMPORTING parameter that a method passes on can be a part of an attribute, or of what a field symbol or reference points to.
This is not reported.`,
      tags: [RuleTag.Syntax],
      badExample: `CLASS lcl_order DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_order,
             bonus TYPE i,
           END OF ty_order.
    CLASS-METHODS add_twice
      IMPORTING
        iv_bonus TYPE i
      CHANGING
        cs_order TYPE ty_order.
ENDCLASS.

CLASS lcl_order IMPLEMENTATION.
  METHOD add_twice.
    cs_order-bonus = cs_order-bonus + iv_bonus.
    cs_order-bonus = cs_order-bonus + iv_bonus.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA ls_order TYPE lcl_order=>ty_order.
  ls_order-bonus = 5.
  lcl_order=>add_twice(
    EXPORTING
      iv_bonus = ls_order-bonus
    CHANGING
      cs_order = ls_order ).`,
      goodExample: `CLASS lcl_order DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_order,
             bonus TYPE i,
           END OF ty_order.
    CLASS-METHODS add_twice
      IMPORTING
        iv_bonus TYPE i
      CHANGING
        cs_order TYPE ty_order.
ENDCLASS.

CLASS lcl_order IMPLEMENTATION.
  METHOD add_twice.
    cs_order-bonus = cs_order-bonus + iv_bonus.
    cs_order-bonus = cs_order-bonus + iv_bonus.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA ls_order TYPE lcl_order=>ty_order.
  DATA lv_bonus TYPE i.
  ls_order-bonus = 5.
  lv_bonus = ls_order-bonus.
  lcl_order=>add_twice(
    EXPORTING
      iv_bonus = lv_bonus
    CHANGING
      cs_order = ls_order ).`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ChangingPassedTwiceConf): void {
    this.conf = conf;
  }

  public initialize(reg: IRegistry): IRule {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject)) {
      return [];
    }

    const issues: Issue[] = [];
    let spaghetti: ISpaghettiScope | undefined = undefined;
    for (const file of obj.getABAPFiles()) {
      // code in macros is not checked
      const statements = file.getStatements().filter(s => !(s.getFirstToken().getStart() instanceof VirtualPosition)
        && s.findFirstExpression(Expressions.ParameterListT) !== undefined
        && s.getTokens().some(t => t.getStr().toUpperCase() === "CHANGING"));
      if (statements.length === 0) {
        continue;
      }
      spaghetti = spaghetti ?? new SyntaxLogic(this.reg, obj).run().spaghetti;
      const methods = methodReferences(spaghetti.getTop(), file.getFilename());
      for (const statement of statements) {
        for (const call of methodCalls(statement, methods)) {
          issues.push(...this.checkCall(call, file, spaghetti));
        }
      }
    }
    return issues;
  }

////////////////////////////////////////

  private checkCall(call: IActualParameter[], file: ABAPFile, spaghetti: ISpaghettiScope): Issue[] {
    const issues: Issue[] = [];
    const isChanging = (p: IActualParameter) => p.formal.getMeta().includes(IdentifierMeta.MethodChanging);
    const byReference = call.filter(p => !p.formal.getMeta().includes(IdentifierMeta.PassByValue)
      && !p.formal.getMeta().includes(IdentifierMeta.MethodReturning));
    const changing = byReference.filter(isChanging);
    if (changing.length === 0 || byReference.length === 1) {
      return issues;
    }

    const locations = new Map<IActualParameter, ILocation | undefined>();
    for (const p of byReference) {
      locations.set(p, findLocation(p, file, spaghetti));
    }

    for (const argument of byReference) {
      const location = locations.get(argument);
      // of two CHANGING parameters, only the second one is reported
      const others = isChanging(argument) ? changing.slice(0, changing.indexOf(argument)) : changing;
      const advice = argument.formal.getMeta().includes(IdentifierMeta.MethodImporting) ? "pass a copy" : "use another variable";
      let found: {overlap: Overlap, message: string} | undefined = undefined;
      for (const other of others) {
        const changed = locations.get(other);
        const overlap = location && changed ? findOverlap(location, changed) : Overlap.None;
        if (location && changed && overlap > (found?.overlap ?? Overlap.None)) {
          const verb = overlap === Overlap.Certain ? "overlaps" : "can overlap";
          found = {overlap, message: `${location.text} ${verb} ${changed.text}, which is passed to CHANGING ` +
            `${other.formal.getName().toLowerCase()} in the same call, ${advice}`};
        }
      }
      if (found !== undefined && (found.overlap === Overlap.Certain || this.conf.reportPossible === true)) {
        issues.push(Issue.atToken(file, argument.actual.getFirstToken(), found.message, this.getMetadata().key, this.conf.severity));
      }
    }
    return issues;
  }

}

////////////////////////////////////////
// where the data of an argument is

/** undefined for literals, constants, expressions, calls and unknown variables */
function findLocation(parameter: IActualParameter, file: ABAPFile, spaghetti: ISpaghettiScope): ILocation | undefined {
  const nodes = chainNodes(parameter.actual);
  if (nodes === undefined) {
    return undefined;
  }
  const scope = spaghetti.lookupPosition(nodes[0].getFirstToken().getStart(), file.getFilename());

  let root: TypedIdentifier | undefined = undefined;
  let indirect = false;
  let offset: string | undefined = undefined;
  let length: string | undefined = undefined;
  // the names without what does not change the type, a substring is a part of the whole field
  const names: (ExpressionNode | TokenNode)[] = [];
  const steps: IStep[] = [];

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const get = node.get();
    const name = node.concatTokens().toUpperCase();

    if (get instanceof Expressions.TableBody) {
      continue;
    } else if (get instanceof Expressions.FieldOffset) {
      offset = name;
      continue;
    } else if (get instanceof Expressions.FieldLength) {
      length = name;
      continue;
    } else if (get instanceof Expressions.SourceField || get instanceof Expressions.TargetField) {
      root = typedIdentifierAt(scope, node.getFirstToken().getStart());
    } else if (get instanceof Expressions.SourceFieldSymbol || get instanceof Expressions.TargetFieldSymbol) {
      root = typedIdentifierAt(scope, node.getFirstToken().getStart());
      indirect = true;
    } else if (get instanceof Expressions.AttributeName) {
      if (root === undefined || (steps.length === 0 && root.getName().toUpperCase() === "ME")) {
        // class=>attribute and me->attribute are the same as the attribute without a prefix
        root = typedIdentifierAt(scope, node.getFirstToken().getStart());
      } else {
        // "names" ends with the arrow
        const isData = chainType(names.slice(0, -1), scope, true) instanceof DataReference;
        indirect = indirect || isData;
        steps.push({kind: isData ? StepKind.Dereference : StepKind.Object, name: ""}, {kind: StepKind.Component, name});
      }
    } else if (get instanceof Expressions.Dereference) {
      indirect = true;
      steps.push({kind: StepKind.Dereference, name: ""});
    } else if (get instanceof Expressions.ComponentName) {
      steps.push({kind: StepKind.Component, name});
    } else if (get instanceof Expressions.TableExpression) {
      steps.push({kind: StepKind.Row, name});
    } else if (node instanceof TokenNode && node.getFirstToken().getStr() === "(") {
      if (nodes[i - 1]?.get() instanceof InstanceArrow) {
        indirect = true;
        steps.push({kind: StepKind.Dereference, name: ""});
      }
      steps.push({kind: StepKind.Dynamic, name: ""});
      names.push(node); // so the type is not known
      break;
    } else if (node instanceof ExpressionNode && !(get instanceof Expressions.ClassName)) {
      return undefined; // eg. an inline declaration
    }
    names.push(node);
  }

  // for a read-only reference, eg. an importing parameter, the data it points to can still be changed
  if (root === undefined || (root.getMeta().includes(IdentifierMeta.ReadOnly) && !steps.some(isReference))) {
    return undefined;
  }

  const formal = parameter.formal.getType();
  let type = chainType(names, scope, true);
  if (type === undefined || type.isGeneric() || (steps.length === 0 && root.getMeta().includes(IdentifierMeta.GenericLength))) {
    type = formal;
  }
  return {
    text: parameter.actual.concatTokens(),
    root: root.getFilename() + ":" + positionKey(root.getStart()),
    steps,
    indirect,
    range: findRange(offset, length),
    type,
    generic: type.isGeneric(),
  };
}

/** the parts of a variable, undefined if the argument is something else */
function chainNodes(actual: ExpressionNode): readonly (ExpressionNode | TokenNode)[] | undefined {
  if (actual.get() instanceof Expressions.Target) {
    return actual.getChildren();
  }
  const [chain, dereference, ...rest] = actual.getChildren();
  if (!(chain instanceof ExpressionNode) || !(chain.get() instanceof Expressions.FieldChain) || rest.length > 0
      || (dereference !== undefined && !(dereference.get() instanceof Expressions.Dereference))) {
    return undefined;
  }
  return dereference === undefined ? chain.getChildren() : [...chain.getChildren(), dereference];
}

function findRange(offset: string | undefined, length: string | undefined): [number, number] | undefined {
  const start = offset === undefined ? "0" : offset.match(/^\+(\d+)$/)?.[1];
  const count = length?.match(/^\((\d+)\)$/)?.[1];
  if (start === undefined || (length !== undefined && length !== "(*)" && count === undefined)) {
    return undefined;
  }
  const first = parseInt(start, 10);
  return [first, count === undefined ? Infinity : first + parseInt(count, 10) - 1];
}

////////////////////////////////////////
// do two arguments overlap

function findOverlap(first: ILocation, second: ILocation): Overlap {
  const byPath = first.root === second.root ? comparePaths(first, second) : undefined;
  if (byPath !== undefined) {
    return byPath;
  }
  return (first.indirect || second.indirect) && typesOverlap(first, second) ? Overlap.Possible : Overlap.None;
}

/** for two parts of the same variable, undefined if it depends on where a reference points to */
function comparePaths(first: ILocation, second: ILocation): Overlap | undefined {
  let ret = Overlap.Certain;
  let i = 0;
  for (; i < first.steps.length && i < second.steps.length; i++) {
    const [a, b] = [first.steps[i], second.steps[i]];
    if (a.kind === StepKind.Dynamic || b.kind === StepKind.Dynamic) {
      return Overlap.Possible;
    } else if (a.kind === b.kind && a.name === b.name) {
      continue;
    } else if (a.kind === StepKind.Row && b.kind === StepKind.Row && !(isIndex(a) && isIndex(b))) {
      ret = Overlap.Possible; // it can be the same row
      continue;
    }
    // different components or rows
    return [...first.steps.slice(i), ...second.steps.slice(i)].some(isReference) ? undefined : Overlap.None;
  }

  const rest = [...first.steps.slice(i), ...second.steps.slice(i)];
  if (rest.length === 0) {
    return first.text.toUpperCase() === second.text.toUpperCase() ? ret : Math.min(ret, compareRanges(first.range, second.range));
  } else if (isReference(rest[0])) {
    // the reference itself is not a part of what it points to
    return Overlap.None;
  }
  return rest.some(isReference) ? undefined : ret;
}

/** for two substrings of the same field, a range is undefined if it is not known until runtime */
function compareRanges(a: ILocation["range"], b: ILocation["range"]): Overlap {
  const isWhole = (r: ILocation["range"]) => r !== undefined && r[0] === 0 && r[1] === Infinity;
  if (isWhole(a) || isWhole(b)) {
    return Overlap.Certain;
  } else if (a === undefined || b === undefined) {
    return Overlap.Possible;
  }
  return a[1] < b[0] || b[1] < a[0] ? Overlap.None : Overlap.Certain;
}

/** the step leaves the variable, and goes to the data or object it points to */
function isReference(step: IStep): boolean {
  return step.kind === StepKind.Dereference || step.kind === StepKind.Object;
}

/** a table expression with a number, "[ 2 ]" */
function isIndex(step: IStep): boolean {
  return /^\[ *\d+ *\]$/.test(step.name);
}

/** the type of one occurs in the type of the other, false if one of the types is not known */
function typesOverlap(first: ILocation, second: ILocation): boolean {
  if (first.generic || second.generic) {
    return [first, second].every(l => !l.type.containsVoid() && !l.type.containsUnknown());
  }
  return occursIn(first.type, second.type) || occursIn(second.type, first.type);
}

/** data references are not followed, as the data they point to is not a part of the variable */
function occursIn(inner: AbstractType, outer: AbstractType): boolean {
  if (sameLayout(inner, outer)) {
    return true;
  } else if (outer instanceof StructureType) {
    return outer.getComponents().some(c => occursIn(inner, c.type));
  } else if (outer instanceof TableType) {
    return occursIn(inner, outer.getRowType());
  }
  return false;
}

/** structures and tables can have the same type without having the same name */
function sameLayout(first: AbstractType, second: AbstractType): boolean {
  if (first instanceof StructureType && second instanceof StructureType) {
    const [a, b] = [first.getComponents(), second.getComponents()];
    return a.length === b.length && a.every((c, i) => sameLayout(c.type, b[i].type));
  } else if (first instanceof TableType && second instanceof TableType) {
    return first.getAccessType() === second.getAccessType() && sameLayout(first.getRowType(), second.getRowType());
  }
  return identicalTypes(first, second);
}
