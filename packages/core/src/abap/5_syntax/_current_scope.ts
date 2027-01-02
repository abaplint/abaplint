import {IdentifierMeta, TypedIdentifier} from "../types/_typed_identifier";
import {ABAPRelease} from "../../version";
import {BuiltIn} from "./_builtin";
import {DDIC} from "../../ddic";
import {Position} from "../../position";
import {SpaghettiScope, SpaghettiScopeNode} from "./spaghetti_scope";
import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {Identifier, removeEscape} from "../4_file_information/_identifier";
import {ScopeType} from "./_scope_type";
import {IRegistryLookup} from "../../_iregistry";
import {IClassDefinition} from "../types/_class_definition";
import {IInterfaceDefinition} from "../types/_interface_definition";
import {IFormDefinition} from "../types/_form_definition";
import {DeferredInformation, IScopeIdentifier} from "./_spaghetti_scope";
import {ReferenceType, IReferenceExtras} from "./_reference";

import {IObject} from "../../objects/_iobject";
import {Class} from "../../objects/class";
import {BehaviorDefinition} from "../../objects/behavior_definition";
import {Interface} from "../../objects/interface";
import {EnhancementSpot} from "../../objects/enhancement_spot";
import {TypePool} from "../../objects/type_pool";
import {SyntaxLogic} from "./syntax";
import {IDDICReferences} from "../../_iddic_references";
import {FunctionGroup} from "../../objects";
import {IMSAGReferences} from "../../_imsag_references";
import {AbstractType} from "../types/basic/_abstract_type";
import {OpenStructure} from "./_open_structure";
import {CharacterType, HexType, NumericType, PackedType, UnknownType, VoidType} from "../types/basic";

/** scopes of constructor expressions, their names are local to the expression */
const EXPRESSION_SCOPES = new Set<string>([ScopeType.For, ScopeType.Let, ScopeType.OpenSQL]);

export class CurrentScope {
  protected readonly reg: IRegistryLookup;
  /** called before the definition of a global class or interface is read */
  private readonly beforeGlobalRead: ((obj: Class | Interface) => void) | undefined;
  protected current: SpaghettiScopeNode | undefined;
  protected allowHeaderUse: string | undefined;
  /** allowHeaderUse in effect when a scope was pushed, restored when it is popped, eg. for nested FOR ALL ENTRIES */
  private readonly allowHeaderUseOuter: Map<SpaghettiScopeNode, string> = new Map();
  protected parentObj: IObject;
  private readonly localFriends: Map<string, string[]> = new Map();
  /** types of the FOR and LET names used in a procedure, key is the scope node of the procedure */
  private readonly localNameTypes: WeakMap<SpaghettiScopeNode, Map<string, AbstractType>> = new WeakMap();
  /** the FOR and LET names used in a procedure, a later declaration of the same name in the procedure is an error */
  private readonly localNamesUsed: WeakMap<SpaghettiScopeNode, Set<string>> = new WeakMap();
  /** row type of the members of a group, key is the identifier of the group variable,
   *  a LOOP AT ... GROUP BY binds the group until its ENDLOOP */
  private readonly groupMemberTypes: Map<string, AbstractType> = new Map();

  /** the structures around the current declaration that are not finished, outermost first */
  private readonly openStructures: OpenStructure[] = [];

  public static buildDefault(reg: IRegistryLookup, obj: IObject, beforeGlobalRead?: (obj: Class | Interface) => void): CurrentScope {
    const s = new CurrentScope(reg, obj, beforeGlobalRead);

    s.push(ScopeType.BuiltIn, ScopeType.BuiltIn, new Position(1, 1), BuiltIn.filename);
    this.addBuiltIn(s, reg.getConfig().getSyntaxSetttings().globalConstants!);

    let name: string = ScopeType.Global;
    if (obj) {
      name = name + "_" + obj.getName();
    }

    s.push(ScopeType.Global, name, new Position(1, 1), name);

    return s;
  }

  private static addBuiltIn(s: CurrentScope, extras: string[]) {
    const b = new BuiltIn(s.reg);
    const builtin = b.get(extras);
    s.addList(builtin);
    for (const t of b.getTypes()) {
      s.addType(t);
    }
  }

  private constructor(reg: IRegistryLookup, obj: IObject, beforeGlobalRead?: (obj: Class | Interface) => void) {
    this.beforeGlobalRead = beforeGlobalRead;
    this.current = undefined;
    this.parentObj = obj;
    this.reg = reg;
  }

///////////////////////////

  public getRelease(): ABAPRelease {
    return this.reg.getConfig().getRelease();
  }

  public getVersion() {
    return this.reg.getConfig().getVersion();
  }

  public getLanguageVersion() {
    return this.reg.getConfig().getLanguageVersion();
  }

  public getOpenABAP() {
    return this.reg.getConfig().isOpenABAP();
  }

  public getRegistry(): IRegistryLookup {
    return this.reg;
  }

  public addType(type: TypedIdentifier | undefined) {
    if (type === undefined) {
      return;
    }
    this.addTypeNamed(type.getName(), type);
  }

  public addTypeNamed(name: string, type: TypedIdentifier | undefined) {
    if (type === undefined) {
      return;
    }
    if (this.current === undefined) {
      return;
    }
    const upper = name.toUpperCase();
    if (this.current.getData().types[upper] !== undefined) {
      throw new Error(`Type name "${name}" already defined`);
    } else if (this.isOO() && this.current.getData().vars[upper] !== undefined) {
      throw new Error(`"${name}" already defined`);
    }
    this.current.setType(upper, type);
  }

  /** runs "declare", which adds the components to the open structure one by one */
  public declareStructure<T>(open: OpenStructure, declare: (open: OpenStructure) => T): T {
    this.openStructures.push(open);
    try {
      return declare(open);
    } finally {
      this.openStructures.pop();
    }
  }

  public getOpenStructures(): readonly OpenStructure[] {
    return this.openStructures;
  }

  public addExtraLikeType(type: TypedIdentifier | undefined) {
    if (type === undefined) {
      return;
    }
    this.addExtraLikeTypeNamed(type.getName(), type);
  }

  public addExtraLikeTypeNamed(name: string, type: TypedIdentifier | undefined) {
    if (type === undefined) {
      return;
    }
    if (this.current === undefined) {
      return;
    }
    const upper = name.toUpperCase();
    if (this.current.getData().extraLikeTypes[upper] !== undefined) {
      throw new Error(`Type name "${name}" already defined`);
    }
    this.current.setExtraLikeType(upper, type);
  }

  public addClassDefinition(c: IClassDefinition) {
    if (this.current === undefined) {
      return;
    }
    const name = c.getName().toUpperCase();
    if (this.current.getData().cdefs[name] !== undefined) {
      throw new Error(`Class "${name}" already defined`);
    }
    this.current.setClassDefinition(name, c);
  }

  public addFormDefinitions(f: readonly IFormDefinition[]) {
    if (this.current === undefined) {
      return;
    }
    this.current.addFormDefinitions(f);
  }

  /** The FORM definitions are built up front, at that point the program level types are not known.
   * When the FORM statement is traversed it is replaced with one resolved in the scope of the FORM */
  public updateFormDefinition(f: IFormDefinition) {
    let search = this.current;
    while (search !== undefined) {
      const forms = search.getData().forms;
      for (let i = 0; i < forms.length; i++) {
        if (forms[i].equals(f)) {
          forms[i] = f;
          return;
        }
      }
      search = search.getParent();
    }
  }

  public addInterfaceDefinition(i: IInterfaceDefinition) {
    if (this.current === undefined) {
      return;
    }
    const name = i.getName().toUpperCase();
    if (this.current.getData().cdefs[name] !== undefined) {
      throw new Error(`Interface "${name}" already defined`);
    }
    this.current.setInterfaceDefinition(name, i);
  }

  public addNamedIdentifier(name: string, identifier: TypedIdentifier) {
    if (this.current === undefined) {
      return;
    }
    const upper = name.toUpperCase();
    if (this.current.getData().vars[upper] !== undefined) {
      throw new Error(`Variable name "${name}" already defined`);
    } else if (this.isOO() && this.current.getData().types[upper] !== undefined) {
      throw new Error(`"${name}" already defined`);
    } else if (this.localNamesUsed.get(this.current)?.has(upper) === true) {
      // a FOR or LET name earlier in the procedure, the system reports it as already declared
      throw new Error(`Variable name "${name}" already defined`);
    }
    this.current.setVariable(upper, identifier);
  }

  public addNamedIdentifierToParent(name: string, identifier: TypedIdentifier) {
    if (this.current === undefined) {
      return;
    }
    const parent = this.current.getParent();
    if (parent === undefined) {
      return;
    }

    const upper = name.toUpperCase();
    if (parent.getData().vars[upper] !== undefined) {
      throw new Error(`Variable name "${name}" already defined`);
    } else if (this.isOO() && parent.getData().types[upper] !== undefined) {
      throw new Error(`"${name}" already defined`);
    }
    parent.setVariable(upper, identifier);
  }

  public addIdentifier(identifier: TypedIdentifier | undefined) {
    if (identifier === undefined) {
      return;
    }
    this.addNamedIdentifier(identifier.getName(), identifier);
  }

  public addDeferred(token: AbstractToken | undefined, type: "CLAS" | "INTF", filename?: string, isPublic?: boolean) {
    if (token === undefined) {
      return;
    }
    this.current!.setDeferred(removeEscape(token.getStr()).toUpperCase(), {token, ooType: type, filename, isPublic});
  }

  /** the DEFINITION DEFERRED statements of the current scope and the scopes around it */
  public listDeferred(): DeferredInformation[] {
    const ret: DeferredInformation[] = [];
    for (let node = this.current; node !== undefined; node = node.getParent()) {
      ret.push(...Object.values(node.getData().deferred));
    }
    return ret;
  }

  public addListPrefix(identifiers: readonly TypedIdentifier[], prefix: string) {
    for (const id of identifiers) {
      this.addNamedIdentifier(prefix + id.getName(), id);
    }
  }

  public addList(identifiers: readonly TypedIdentifier[]) {
    for (const id of identifiers) {
      this.addIdentifier(id);
    }
  }

  public addReference(
    usage: AbstractToken | undefined,
    referencing: Identifier | undefined,
    type: ReferenceType | ReferenceType[] | undefined,
    filename: string,
    extra?: IReferenceExtras) {

    if (usage === undefined || type === undefined) {
      return;
    }

    const position = new Identifier(usage, filename);
    if (Array.isArray(type)) {
      for (const t of type) {
        this.current?.addReference({position, resolved: referencing, referenceType: t, extra});
      }
    } else {
      this.current?.addReference({position, resolved: referencing, referenceType: type, extra});
    }
  }

  public addSQLConversion(fieldName: string, message: string, token: AbstractToken) {
    this.current?.addSQLConversion({fieldName, message, token});
  }

///////////////////////////

  public findFunctionModule(name: string | undefined) {
    if (name === undefined) {
      return undefined;
    }
    for (const fugr of this.reg.getObjectsByType("FUGR")) {
      const func = (fugr as FunctionGroup).getModule(name);
      if (func !== undefined) {
        return func;
      }
    }
    return undefined;
  }

  public findObjectDefinition(name: string | undefined): IClassDefinition | IInterfaceDefinition | undefined {
    if (name === undefined) {
      return undefined;
    }
    const clas = this.findClassDefinition(name);
    if (clas) {
      return clas;
    }
    const intf = this.findInterfaceDefinition(name);
    if (intf) {
      return intf;
    }
    return undefined;
  }

  /** the BDEF from "FOR BEHAVIOR OF" of the enclosing global class, undefined if not a behavior pool */
  public findBehaviorDefinition(): BehaviorDefinition | undefined {
    if (this.parentObj.getType() !== "CLAS") {
      return undefined;
    }
    const name = (this.parentObj as Class).getClassDefinition()?.behaviorDefinitionName;
    return this.findBehaviorDefinitionByName(name);
  }

  public findBehaviorDefinitionByName(name: string | undefined): BehaviorDefinition | undefined {
    if (name === undefined) {
      return undefined;
    }
    return this.reg.getObject("BDEF", name) as BehaviorDefinition | undefined;
  }

  public isBadiDef(name: string): boolean {
    const upper = name.toUpperCase();
    for (const enhs of this.reg.getObjectsByType("ENHS")) {
      for (const def of (enhs as EnhancementSpot).listBadiDefinitions()) {
        if (def.name.toUpperCase() === upper) {
          return true;
        }
      }
    }
    return false;
  }

  public existsObject(name: string | undefined): {id: Identifier | undefined, ooType?: IReferenceExtras["ooType"], RTTIName?: string} | undefined {
    if (name === undefined) {
      return undefined;
    }
    name = removeEscape(name);

    let prefixRTTI = "";
    if (this.parentObj.getType() === "PROG") {
      prefixRTTI = "\\PROGRAM=" + this.parentObj.getName();
    } else if (this.parentObj.getType() === "CLAS") {
      prefixRTTI = "\\CLASS-POOL=" + this.parentObj.getName();
    }

    const findLocalClass = this.current?.findClassDefinition(name);
    if (findLocalClass) {
      if (findLocalClass.isGlobal() === true) {
        prefixRTTI = "";
      }
      return {id: findLocalClass, ooType: "CLAS", RTTIName: prefixRTTI + "\\CLASS=" + findLocalClass.getName()};
    }

    const globalClas = this.reg.getObject("CLAS", name);
    if (globalClas) {
      return {id: globalClas.getIdentifier(), ooType: "CLAS", RTTIName: "\\CLASS=" + globalClas.getName()};
    }

    const findLocalInterface = this.current?.findInterfaceDefinition(name);
    if (findLocalInterface) {
      if (findLocalInterface.isGlobal() === true) {
        prefixRTTI = "";
      }
      return {id: findLocalInterface, ooType: "INTF", RTTIName: prefixRTTI + "\\INTERFACE=" + findLocalInterface.getName()};
    }

    const globalIntf = this.reg.getObject("INTF", name);
    if (globalIntf) {
      return {id: globalIntf.getIdentifier(), ooType: "INTF", RTTIName: "\\INTERFACE=" + globalIntf.getName()};
    }

    const def = this.current?.findDeferred(name);
    if (def !== undefined) {
      let rttiName = prefixRTTI;
      switch (def.ooType) {
        case "INTF":
          rttiName = rttiName + "\\INTERFACE=" + name;
          break;
        default:
          rttiName = rttiName + "\\CLASS=" + name;
          break;
      }
      return {id: def.id, ooType: def.ooType, RTTIName: rttiName};
    }

    return undefined;
  }

///////////////////////////

  /** Lookup class in local and global scope */
  public findClassDefinition(name: string | undefined): IClassDefinition | undefined {
    if (name === undefined) {
      return undefined;
    }

    name = removeEscape(name);
    const clocal = this.current?.findClassDefinition(name);
    if (clocal) {
      return clocal;
    }

    const cglobal = this.reg.getObject("CLAS", name) as Class | undefined;
    if (cglobal) {
      this.beforeGlobalRead?.(cglobal);
      return cglobal.getDefinition();
    }

    return undefined;
  }

  public findTypePoolConstant(name: string | undefined): TypedIdentifier | undefined {
    // the type pool name is the part before the first underscore, 2 to 5 characters long
    const underscore = name === undefined ? -1 : name.indexOf("_");
    if (name === undefined || underscore <= 1 || underscore > 5) {
      return undefined;
    }

    const typePoolName = name.substring(0, underscore);

    if (this.parentObj.getType() === "TYPE"
        && this.parentObj.getName().toUpperCase() === typePoolName.toUpperCase()) {
// dont recurse into itself
      return undefined;
    }

    const typePool = this.reg.getObject("TYPE", typePoolName) as TypePool | undefined;
    if (typePool === undefined) {
      return undefined;
    }

    const spag = new SyntaxLogic(this.reg, typePool).run().spaghetti.getFirstChild()?.getFirstChild();

    const found = spag?.findVariable(name);
    return found;
  }

  public findTypePoolType(name: string): TypedIdentifier | undefined {
    if (name.includes("_") === false) {
      return undefined;
    }

    const typePoolName = name.split("_")[0];

    if (typePoolName.length <= 2 || typePoolName.length > 5) {
      return undefined;
    }

    if (this.parentObj.getType() === "TYPE"
        && this.parentObj.getName().toUpperCase() === typePoolName.toUpperCase()) {
// dont recurse into itself
      return undefined;
    }

    const typePool = this.reg.getObject("TYPE", typePoolName) as TypePool | undefined;
    if (typePool === undefined) {
      return undefined;
    }

    if (new DDIC(this.reg).lookupNoVoid(name) !== undefined) {
      // this is tricky, it should not do recursion when parsing the type pool itself,
      // think about DTEL ABAP_ENCOD vs TYPE ABAP
      return undefined;
    }

    const spag = new SyntaxLogic(this.reg, typePool).run().spaghetti.getFirstChild()?.getFirstChild();

    const found = spag?.findType(name);
    return found;
  }

  /** Lookup interface in local and global scope */
  public findInterfaceDefinition(name: string | undefined): IInterfaceDefinition | undefined {
    if (name === undefined) {
      return undefined;
    }

    name = removeEscape(name);
    const ilocal = this.current?.findInterfaceDefinition(name);
    if (ilocal) {
      return ilocal;
    }

    const iglobal = this.reg.getObject("INTF", name) as Interface | undefined;
    if (iglobal) {
      this.beforeGlobalRead?.(iglobal);
      return iglobal.getDefinition();
    }

    return undefined;
  }

  public findFormDefinition(name: string): IFormDefinition | undefined {
    return this.current?.findFormDefinition(removeEscape(name));
  }

  public findType(name: string | undefined): TypedIdentifier | undefined {
    if (name === undefined) {
      return undefined;
    }
    return this.current?.findType(name);
  }

  public findExtraLikeType(name: string | undefined): TypedIdentifier | undefined {
    if (name === undefined) {
      return undefined;
    }
    return this.current?.findExtraLikeType(name);
  }

  public findVariable(name: string | undefined): TypedIdentifier | undefined {
    if (name === undefined) {
      return undefined;
    }
    name = removeEscape(name);
    const found = this.current?.findVariable(name);
    if (found) {
      return found;
    }
    return this.findTypePoolConstant(name);
  }

  /** true if the variable "name" is declared in a scope inside the one that declares "other" */
  public isInnerVariable(name: string, other: string): boolean {
    name = removeEscape(name);
    other = removeEscape(other);
    let search = this.current;
    while (search !== undefined) {
      const vars = search.getData().vars;
      if (vars[other.toUpperCase()] !== undefined) {
        return false;
      } else if (vars[name.toUpperCase()] !== undefined) {
        return true;
      }
      search = search.getParent();
    }
    return false;
  }

  public findReturningParameter(): TypedIdentifier | undefined {
    for (const v in this.current?.getData().vars || {}) {
      const variable = this.current!.getData().vars[v];
      if (variable.getMeta().includes(IdentifierMeta.MethodReturning)) {
        return variable;
      }
    }

    return undefined;
  }

///////////////////////////

  public getDDIC(): DDIC {
    return new DDIC(this.reg);
  }

  public getDDICReferences(): IDDICReferences {
    return this.reg.getDDICReferences();
  }

  public getMSAGReferences(): IMSAGReferences {
    return this.reg.getMSAGReferences();
  }

  public getParentObj(): IObject {
    return this.parentObj;
  }

  public getName(): string {
    if (this.current === undefined) {
      throw new Error("error, getName");
    }
    return this.current.getIdentifier().sname;
  }

  public getType(): ScopeType {
    if (this.current === undefined) {
      throw new Error("error, getType");
    }
    return this.current.getIdentifier().stype;
  }

  public push(stype: ScopeType, sname: string, start: Position, filename: string): void {
    const identifier: IScopeIdentifier = {stype, sname, start, filename, end: undefined};

    if (this.current === undefined) {
      // the top node
      this.current = new SpaghettiScopeNode(identifier, undefined);
    } else {
      const parent = this.current;
      this.current = new SpaghettiScopeNode(identifier, parent);
      parent.addChild(this.current);
    }

    if (this.allowHeaderUse !== undefined) {
      this.allowHeaderUseOuter.set(this.current, this.allowHeaderUse);
    }
  }

  public isOO(): boolean {
    let curr = this.current;
    while (curr !== undefined) {
      const stype = curr.getIdentifier().stype;
      if (stype === ScopeType.ClassDefinition
//          || stype === ScopeType.ClassImplementation
          || stype === ScopeType.Interface) {
        return true;
      }
      curr = curr.getParent();
    }
    return false;
  }

  public isAnyOO(): boolean {
    let curr = this.current;
    while (curr !== undefined) {
      const stype = curr.getIdentifier().stype;
      if (stype === ScopeType.ClassDefinition
          || stype === ScopeType.ClassImplementation
          || stype === ScopeType.Interface) {
        return true;
      }
      curr = curr.getParent();
    }
    return false;
  }

  public isInStaticMethod(): boolean {
    let curr = this.current;
    while (curr !== undefined) {
      const stype = curr.getIdentifier().stype;
      if (stype === ScopeType.MethodInstance) {
        return false;
      } else if (stype === ScopeType.ClassImplementation) {
        return true;
      }
      curr = curr.getParent();
    }
    return false;
  }

  public addLocalFriend(className: string, friendName: string): void {
    const key = className.toUpperCase();
    const list = this.localFriends.get(key) ?? [];
    list.push(friendName.toUpperCase());
    this.localFriends.set(key, list);
  }

  public isLocalFriend(className: string, friendName: string): boolean {
    return this.localFriends.get(className.toUpperCase())?.includes(friendName.toUpperCase()) === true;
  }

  /**
   * Checks a local name of a constructor expression, FOR, LET and REDUCE INIT, before it is added,
   * returns the error message, or undefined when the name can be declared.
   * The name cannot be a data object of the procedure or of an enclosing expression, attributes and
   * globals seen from a method or a form are only obscured, which ABAP reports as a warning.
   * Within a procedure, a name can be reused by another expression only with the same type.
   */
  /** checks an inline name of FOR, LET or an inline declaration, see findLocalNameType( ) for the type to give it */
  public checkLocalName(name: string, type: AbstractType | undefined): string | undefined {
    name = removeEscape(name);
    const upper = name.toUpperCase();
    let procedure = this.current;
    while (procedure !== undefined) {
      if (procedure.getData().vars[upper] !== undefined) {
        return `Variable ${name} already defined`;
      }
      if (EXPRESSION_SCOPES.has(procedure.getIdentifier().stype) === false) {
        break;
      }
      procedure = procedure.getParent();
    }

    if (procedure !== undefined && EXPRESSION_SCOPES.has(procedure.getIdentifier().stype) === false) {
      let used = this.localNamesUsed.get(procedure);
      if (used === undefined) {
        used = new Set();
        this.localNamesUsed.set(procedure, used);
      }
      used.add(upper);
    }

    if (procedure === undefined || type === undefined || CurrentScope.isComparable(type) === false) {
      return undefined;
    }
    let names = this.localNameTypes.get(procedure);
    if (names === undefined) {
      names = new Map();
      this.localNameTypes.set(procedure, names);
    }
    const previous = names.get(upper);
    if (previous === undefined) {
      names.set(upper, type);
    } else if (previous.toText(0) !== type.toText(0) && CurrentScope.isSameUnnamedKind(previous, type) === false) {
      return `Variable ${name} already defined with a different type`;
    }
    return undefined;
  }

  /** the type a reused inline name keeps from its first declaration in the procedure, undefined if there is none */
  public findLocalNameType(name: string): AbstractType | undefined {
    name = removeEscape(name);
    let procedure = this.current;
    while (procedure !== undefined && EXPRESSION_SCOPES.has(procedure.getIdentifier().stype)) {
      procedure = procedure.getParent();
    }
    if (procedure === undefined) {
      return undefined;
    }
    return this.localNameTypes.get(procedure)?.get(name.toUpperCase());
  }

  /** ABAP is expected to compare a type without a name, like the type of a literal or of DATA ... TYPE c LENGTH 2,
   *  by its kind only, the length and the decimals do not matter */
  private static isSameUnnamedKind(previous: AbstractType, type: AbstractType): boolean {
    if (previous.getQualifiedName() !== undefined || type.getQualifiedName() !== undefined) {
      return false;
    }
    return (previous instanceof CharacterType && type instanceof CharacterType)
      || (previous instanceof NumericType && type instanceof NumericType)
      || (previous instanceof HexType && type instanceof HexType)
      || (previous instanceof PackedType && type instanceof PackedType);
  }

  /** types are compared by their structure, ABAP compares the declared types, so this finds a subset of the errors */
  private static isComparable(type: AbstractType): boolean {
    return !(type instanceof VoidType)
      && !(type instanceof UnknownType)
      && type.containsVoid() === false
      && type.isGeneric() === false
      && type.toText(0).includes("Unknown type") === false;
  }

  public setGroupMemberType(group: TypedIdentifier, rowType: AbstractType): void {
    this.groupMemberTypes.set(CurrentScope.groupKey(group), rowType);
  }

  public findGroupMemberType(group: TypedIdentifier): AbstractType | undefined {
    return this.groupMemberTypes.get(CurrentScope.groupKey(group));
  }

  public removeGroupMemberType(group: TypedIdentifier): void {
    this.groupMemberTypes.delete(CurrentScope.groupKey(group));
  }

  private static groupKey(group: TypedIdentifier): string {
    return group.getFilename() + ":" + group.getStart().getRow() + ":" + group.getStart().getCol();
  }

  /** the class whose definition or implementation encloses the current code, undefined outside a class */
  public getEnclosingClassOrDefinitionName(): string | undefined {
    let curr = this.current;
    while (curr !== undefined) {
      const stype = curr.getIdentifier().stype;
      if (stype === ScopeType.ClassImplementation || stype === ScopeType.ClassDefinition) {
        return curr.getIdentifier().sname;
      }
      curr = curr.getParent();
    }
    return undefined;
  }

  public getEnclosingMethodName(): string | undefined {
    let curr = this.current;
    while (curr !== undefined) {
      const stype = curr.getIdentifier().stype;
      if (stype === ScopeType.Method || stype === ScopeType.MethodInstance) {
        return curr.getIdentifier().sname;
      }
      curr = curr.getParent();
    }
    return undefined;
  }

  public getEnclosingClassName(): string | undefined {
    let curr = this.current;
    while (curr !== undefined) {
      if (curr.getIdentifier().stype === ScopeType.ClassImplementation) {
        return curr.getIdentifier().sname;
      }
      curr = curr.getParent();
    }
    return undefined;
  }

  /** true in the code of a program, a function module or a form, outside any class or interface */
  public isOutsideOO(): boolean {
    let curr = this.current;
    let program = false;
    while (curr !== undefined) {
      const stype = curr.getIdentifier().stype;
      if (stype === ScopeType.ClassDefinition
          || stype === ScopeType.ClassImplementation
          || stype === ScopeType.Interface
          || stype === ScopeType.MethodDefinition
          || stype === ScopeType.Dummy) {
        return false;
      } else if (stype === ScopeType.Program
          || stype === ScopeType.FunctionGroup
          || stype === ScopeType.FunctionModule
          || stype === ScopeType.Form
          || stype === ScopeType.SelectionEvent) {
        program = true;
      }
      curr = curr.getParent();
    }
    return program;
  }

  public isGlobalOO(): boolean {
    return this.parentObj.getType() === "INTF" || this.parentObj.getType() === "CLAS";
  }

  public isTypePool(): boolean {
    return this.current?.getIdentifier().filename.endsWith(".type.abap") === true || false;
  }

  public setAllowHeaderUse(name: string) {
// workaround for SELECT FOR ALL ENTRIES
    this.allowHeaderUse = name;
  }

  public isAllowHeaderUse(name: string) {
    return name.toUpperCase() === this.allowHeaderUse?.toUpperCase();
  }

  public pop(end: Position): SpaghettiScope {

    if (this.current === undefined) {
      this.allowHeaderUse = undefined;
      throw new Error("something wrong, top scope popped");
    }
    this.allowHeaderUse = this.allowHeaderUseOuter.get(this.current);
    this.allowHeaderUseOuter.delete(this.current);
    this.current.setEnd(end);

    const current = this.current;
    this.current = this.current.getParent();
    return new SpaghettiScope(current);
  }
}
