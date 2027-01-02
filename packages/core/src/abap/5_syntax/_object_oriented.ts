import * as Statements from "../2_statements/statements";
import * as Expressions from "../2_statements/expressions";
import {StatementNode} from "../nodes";
import {CurrentScope} from "./_current_scope";
import {IClassDefinition} from "../types/_class_definition";
import {IMethodDefinition} from "../types/_method_definition";
import {IInterfaceDefinition} from "../types/_interface_definition";
import {ClassAttribute} from "../types/class_attribute";
import {ClassConstant} from "../types/class_constant";
import {IEventDefinition} from "../types/_event_definition";
import {TypedIdentifier} from "../types/_typed_identifier";
import {Visibility} from "../4_file_information/visibility";
import {IReferenceExtras} from "./_reference";
import {ClassDefinition} from "../types";
import {removeEscape} from "../4_file_information/_identifier";

// todo, think some of the public methods can be made private
// todo: changet this class to static? for performance
export class ObjectOriented {
  private readonly scope: CurrentScope;

  public constructor(scope: CurrentScope) {
    this.scope = scope;
  }

  private fromInterfaceByName(name: string, ignore: string[]): string[] {
    const idef = this.scope.findInterfaceDefinition(name);
    if (idef === undefined || ignore.includes(name.toUpperCase())) {
      return [];
    }
    const ret: string[] = [name.toUpperCase()];

    for (const t of idef.getTypeDefinitions().getAll()) {
      const n = name + "~" + t.type.getName();
      this.scope.addTypeNamed(n, t.type);
    }

    this.scope.addListPrefix(idef.getAttributes().getConstants(), name + "~");
    this.scope.addListPrefix(idef.getAttributes().getStatic(), name + "~");
    this.scope.addListPrefix(idef.getAttributes().getInstance(), name + "~");

    // aliases defined in the interface, ie. "lif~alias"
    for (const alias of idef.getAliases()) {
      const [compInterface, compName] = alias.getComponent().split("~");
      const compDef = this.scope.findObjectDefinition(compInterface);
      const n = name + "~" + alias.getName();
      const attribute = this.searchAttributeOrConstant(compDef, compName);
      if (attribute) {
        this.scope.addNamedIdentifier(n, attribute);
        continue;
      }
      const type = this.searchTypeName(compDef, compName);
      if (type) {
        this.scope.addTypeNamed(n, type);
      }
    }

    for (const i of idef.getImplementing()) {
      if (ignore.includes(i.name.toUpperCase())) {
        continue;
      }
      ret.push(...this.fromInterfaceByName(i.name, ignore));
      ignore.push(i.name.toUpperCase());
      ret.push(i.name.toUpperCase());
    }
    return ret;
  }

  public addAliasedAttributes(classDefinition: IClassDefinition, inherited = false): void {
    for (const alias of classDefinition.getAliases() || []) {
      if (inherited === true && alias.getVisibility() === Visibility.Private) {
        continue;
      }
      const comp = alias.getComponent();
      const idef = this.scope.findInterfaceDefinition(comp.split("~")[0]);
      if (idef) {
        const found = this.searchAttributeOrConstant(idef, comp.split("~")[1]);
        if (found) {
          this.scope.addNamedIdentifier(alias.getName(), found);
        }
      }
    }
  }

  public addAliasedTypes(classDefinition: IClassDefinition, inherited = false): void {
    for (const alias of classDefinition.getAliases() || []) {
      if (inherited === true && alias.getVisibility() === Visibility.Private) {
        continue;
      }
      const comp = alias.getComponent();
      const idef = this.scope.findInterfaceDefinition(comp.split("~")[0]);
      if (idef) {
        const found = this.searchTypeName(idef, comp.split("~")[1]);
        if (found) {
          this.scope.addTypeNamed(alias.getName(), found);
        }
      }
    }
  }

  private findMethodInInterface(interfaceName: string, methodName: string):
  {method: IMethodDefinition, def: IInterfaceDefinition} | undefined {

    const idef = this.scope.findInterfaceDefinition(interfaceName);
    if (idef) {
      const method = idef.getMethodDefinitions().getByName(methodName);
      if (method) {
        return {method, def: idef};
      }
      return this.findMethodViaAlias(methodName, idef);
    }
    return undefined;
  }

  private findMethodViaAlias(methodName: string, def: IClassDefinition | IInterfaceDefinition):
  {method: IMethodDefinition, def: IInterfaceDefinition} | undefined {

    for (const a of def.getAliases() || []) {
      if (a.getName().toUpperCase() === methodName.toUpperCase()) {
        const comp = a.getComponent();
        const res = this.findMethodInInterface(comp.split("~")[0], comp.split("~")[1]);
        if (res) {
          return res;
        }
      }
    }
    return undefined;
  }

  public methodReferenceExtras(foundDef: IInterfaceDefinition | IClassDefinition | undefined,
                               ooName: string | undefined): IReferenceExtras {
    if (foundDef === undefined) {
      return {
        ooName: ooName,
        ooType: undefined,
      };
    }
    return {
      ooName: foundDef?.getName(),
      ooType: foundDef instanceof ClassDefinition ? "CLAS" : "INTF",
    };
  }

  public findClassName(node: StatementNode): string {
    if (!(node.get() instanceof Statements.ClassImplementation
        || node.get() instanceof Statements.ClassDefinition)) {
      throw new Error("findClassName, unexpected node type");
    }
    const className = node.findFirstExpression(Expressions.ClassName);
    if (className === undefined) {
      throw new Error("findClassName, unexpected node type");
    }
    return removeEscape(className.getFirstToken().getStr());
  }

  public findInterfaces(cd: IClassDefinition | IInterfaceDefinition): readonly {name: string, partial: boolean}[] {
    const ret = [...cd.getImplementing()];

    for (const r of ret) {
      const nested = this.scope.findInterfaceDefinition(r.name)?.getImplementing();
      if (nested) {
        ret.push(...nested);
      }
    }

    const sup = cd.getSuperClass();
    if (sup) {
      try {
        ret.push(...this.findInterfaces(this.findSuperDefinition(sup)));
      } catch {
// ignore errors, they will show up as variable not found anyhow
      }
    }

    return ret;
  }

  // does the supplied class have friendship with "friendName"?
  // note that interfaces of the friend, and subclasses of the friend also have friendship
  // returns the visibility as text if a member declared in foundDef, reached via def, cannot be accessed from enclosing
  public memberNotVisible(
    visibility: Visibility,
    def: IClassDefinition | IInterfaceDefinition | undefined,
    foundDef: IClassDefinition | IInterfaceDefinition | undefined,
    enclosing: string | undefined): string | undefined {

    if (visibility === Visibility.Public || foundDef === undefined) {
      return undefined;
    } else if (!(foundDef instanceof ClassDefinition)) {
      // interface members are always public
      return undefined;
    }

    const name = foundDef.getName().toUpperCase();
    enclosing = enclosing?.toUpperCase();
    if (enclosing === undefined) {
      // a program, a function module or a form is not a friend nor a subclass, only public members are visible
      if (this.scope.isOutsideOO()) {
        return visibility === Visibility.Protected ? "protected" : "private";
      }
      return undefined;
    } else if (enclosing === name) {
      // in the declaring class, a protected member cannot be reached via a reference typed with a subclass
      if (visibility === Visibility.Protected
          && def instanceof ClassDefinition
          && def.getName().toUpperCase() !== name
          && this.hasFriendship(def, enclosing) === false) {
        return "protected";
      }
      return undefined;
    }

    // only the friendship granted by the static type used at the call site counts, it also gives
    // access to inherited members, while friendship granted by a super class does not apply
    // when the member is reached via a reference typed with a subclass
    const staticType: IClassDefinition = def instanceof ClassDefinition ? def : foundDef;
    if (this.hasFriendship(staticType, enclosing)) {
      return undefined;
    }

    if (visibility === Visibility.Protected) {
      // subclasses can access protected members
      let sup = this.scope.findClassDefinition(enclosing)?.getSuperClass();
      while (sup !== undefined) {
        if (sup.toUpperCase() === name) {
          return undefined;
        }
        sup = this.scope.findClassDefinition(sup)?.getSuperClass();
      }
      return "protected";
    }

    return "private";
  }

  // the fixture methods of a test class are called by ABAP Unit only, returns the message otherwise
  public checkSpecialTestMethodCall(
    method: IMethodDefinition | undefined,
    foundDef: IClassDefinition | IInterfaceDefinition | undefined): string | undefined {

    if (method === undefined
        || !(foundDef instanceof ClassDefinition)
        || foundDef.isForTesting() === false) {
      return undefined;
    }
    const name = method.getName().toUpperCase();
    if (["SETUP", "TEARDOWN", "CLASS_SETUP", "CLASS_TEARDOWN"].includes(name) === false) {
      return undefined;
    }
    return `The special method "${name}" cannot be called directly`;
  }

  // classic exceptions cannot be raised in a method declaring class based exceptions, returns the message otherwise
  public checkClassicException(): string | undefined {
    const methodName = this.scope.getEnclosingMethodName();
    const classDef = this.scope.findClassDefinition(this.scope.getEnclosingClassName());
    if (methodName && classDef && this.searchMethodName(classDef, methodName).method?.getRaising().length) {
      return "Classic exceptions cannot be raised in methods with class based exceptions";
    }
    return undefined;
  }

  // RAISE EXCEPTION and THROW are not allowed in a method whose interface declares classic EXCEPTIONS,
  // not even for a CX_NO_CHECK class
  public checkClassBasedException(): string | undefined {
    const methodName = this.scope.getEnclosingMethodName();
    const classDef = this.scope.findClassDefinition(this.scope.getEnclosingClassName());
    if (methodName && classDef && this.searchMethodName(classDef, methodName).method?.getExceptions().length) {
      return "Old exceptions and class-based exceptions cannot be used at the same time";
    }
    return undefined;
  }

  // SUPER-> can only call the previous implementation of the method it is used in, returns the message otherwise
  // both names are resolved in the super class, so an alias and the method it stands for are the same
  public checkSuperCall(
    superDef: IClassDefinition | IInterfaceDefinition | undefined,
    methodName: string | undefined): string | undefined {

    const enclosing = this.scope.getEnclosingMethodName();
    if (methodName === undefined
        || enclosing === undefined
        || methodName.toUpperCase() === enclosing.toUpperCase()) {
      return undefined;
    }
    const message = "SUPER-> can only be used to call the previous implementation of the same method";
    // a method that is not a redefinition has no previous implementation
    const enclosingClass = this.scope.findClassDefinition(this.scope.getEnclosingClassName());
    const ownDefinition = enclosingClass?.getMethodDefinitions().getByName(enclosing);
    if (ownDefinition !== undefined && ownDefinition.isRedefinition() === false) {
      return message;
    }
    const called = this.searchMethodName(superDef, methodName).method;
    const own = this.searchMethodName(superDef, enclosing).method;
    if (called === undefined || own === undefined || called === own) {
      return undefined;
    }
    return message;
  }

  /** can the class enclosing change a READ-ONLY attribute reached via def, the static type of the reference or the class
   * in front of "=>"? Only if def is the class itself or one of its super classes, or grants it friendship. An attribute
   * reached via a subclass, a class that only inherits the friendship, or an interface reference cannot be changed */
  public canChangeReadOnly(def: IClassDefinition | IInterfaceDefinition, enclosing: string | undefined): boolean {
    if (enclosing === undefined) {
      return this.scope.isOutsideOO() === false;
    } else if (!(def instanceof ClassDefinition)) {
      return false;
    }

    const name = def.getName().toUpperCase();
    const visited = new Set<string>();
    let current: string | undefined = enclosing.toUpperCase();
    while (current !== undefined && visited.has(current) === false) {
      if (current === name) {
        return true;
      }
      visited.add(current);
      const cdef = this.scope.findClassDefinition(current);
      if (cdef === undefined) {
        // an unknown super class, it might inherit from def
        return true;
      }
      current = cdef.getSuperClass()?.toUpperCase();
    }

    return this.hasFriendship(def, enclosing);
  }

  // the class declaring the attribute or constant, searched from def up through the super classes
  public findAttributeOwner(
    def: IClassDefinition | IInterfaceDefinition | undefined,
    found: ClassAttribute | ClassConstant): IClassDefinition | undefined {

    return this.findDeclaringClass(def, c => c.getAttributes().getAll().includes(found as ClassAttribute)
      || c.getAttributes().getConstants().includes(found as ClassConstant));
  }

  /** visibility issue for a component reached via an alias declared in def or one of its super classes,
   * undefined if the name is not an alias or the alias can be accessed */
  public aliasNotVisible(
    def: IClassDefinition | IInterfaceDefinition | undefined,
    name: string,
    enclosing: string | undefined): string | undefined {

    if (name.includes("~")) {
      return undefined;
    }
    const upper = name.toUpperCase();
    const owner = this.findDeclaringClass(def, c => c.getAliases().some(a => a.getName().toUpperCase() === upper));
    const alias = owner?.getAliases().find(a => a.getName().toUpperCase() === upper);
    if (alias === undefined) {
      return undefined;
    }
    return this.memberNotVisible(alias.getVisibility(), def, owner, enclosing);
  }

  /** def or the first of its super classes for which declares is true, undefined for an interface,
   * a member of an implemented interface or alias, and a super class which is not found */
  public findDeclaringClass(
    def: IClassDefinition | IInterfaceDefinition | undefined,
    declares: (c: IClassDefinition) => boolean): IClassDefinition | undefined {

    const visited = new Set<string>();
    let current: IClassDefinition | IInterfaceDefinition | undefined = def;
    while (current instanceof ClassDefinition && visited.has(current.getName().toUpperCase()) === false) {
      visited.add(current.getName().toUpperCase());
      if (declares(current)) {
        return current;
      }
      const sup: string | undefined = current.getSuperClass();
      current = sup === undefined ? undefined : this.scope.findClassDefinition(sup);
    }
    return undefined;
  }

  public hasFriendship(cd: IClassDefinition, friendName: string): boolean {
    const friends = cd.getFriends().map(f => f.toUpperCase());
    const isFriend = (name: string) =>
      friends.includes(name.toUpperCase()) || this.scope.isLocalFriend(cd.getName(), name);

    if (isFriend(friendName)) {
      return true;
    }

    const friendDefinition = this.scope.findClassDefinition(friendName);
    if (friendDefinition === undefined) {
      return false;
    }

    if (this.findInterfaces(friendDefinition).some(i => friends.includes(i.name.toUpperCase()))) {
      return true;
    }

    let sup = friendDefinition.getSuperClass();
    while (sup !== undefined) {
      if (isFriend(sup)) {
        return true;
      }
      sup = this.scope.findClassDefinition(sup)?.getSuperClass();
    }

    return false;
  }

  public searchEvent(
    def: IClassDefinition | IInterfaceDefinition | undefined,
    name: string | undefined): IEventDefinition | undefined {

    if (def === undefined || name === undefined) {
      return undefined;
    }

    const found = def.getEvents().find(e => e.getName().toUpperCase() === name?.toUpperCase());
    if (found) {
      return found;
    }

    if (name.includes("~")) {
      // event of an implemented interface, ie. "if_name~event_name"
      const [interfaceName, eventName] = name.split("~");
      return this.searchEvent(this.scope.findInterfaceDefinition(interfaceName), eventName);
    }

    for (const a of def.getAliases() || []) {
      if (a.getName().toUpperCase() === name.toUpperCase()) {
        const comp = a.getComponent();
        const res = this.searchEvent(this.scope.findObjectDefinition(comp.split("~")[0]), comp.split("~")[1]);
        if (res) {
          return res;
        }
      }
    }

    const sup = def.getSuperClass();
    if (sup) {
      return this.searchEvent(this.findSuperDefinition(sup), name);
    }

    return undefined;
  }

  // search in via super class, interfaces and aliases
  public searchAttributeName(
    def: IClassDefinition | IInterfaceDefinition | undefined,
    name: string | undefined): ClassAttribute | undefined {

    if (def === undefined || name === undefined) {
      return undefined;
    }

    const upper = name.toUpperCase();
    const attr = def.getAttributes();
    if (attr) {
      for (const a of attr.getAll()) {
        if (a.getName().toUpperCase() === upper) {
          return a;
        }
      }
    }

    for (const a of def.getAliases() || []) {
      if (a.getName().toUpperCase() === upper) {
        const comp = a.getComponent();
        const res = this.searchAttributeName(this.scope.findObjectDefinition(comp.split("~")[0]), comp.split("~")[1]);
        if (res) {
          return res;
        }
      }
    }

    if (name.includes("~")) {
      const interfaceName = upper.split("~")[0];
      if (this.listInterfacesRecursive(def).includes(interfaceName)) {
        return this.searchAttributeName(this.scope.findInterfaceDefinition(interfaceName), name.split("~")[1]);
      }
    }

    const sup = def.getSuperClass();
    if (sup) {
      return this.searchAttributeName(this.findSuperDefinition(sup), name);
    }

    return undefined;
  }

  // search in via super class, interfaces and aliases
  public searchTypeName(
    def: IClassDefinition | IInterfaceDefinition | undefined,
    name: string | undefined): TypedIdentifier | undefined {

    if (def === undefined || name === undefined) {
      return undefined;
    }

    const search = def.getTypeDefinitions().getByName(name);
    if (search) {
      return search;
    }

    for (const a of def.getAliases()) {
      if (a.getName().toUpperCase() === name.toUpperCase()) {
        const comp = a.getComponent();
        const res = this.searchTypeName(this.scope.findObjectDefinition(comp.split("~")[0]), comp.split("~")[1]);
        if (res) {
          return res;
        }
      }
    }

    if (name.includes("~")) {
      const interfaceName = name.split("~")[0].toUpperCase();
      if (this.listInterfacesRecursive(def).includes(interfaceName)) {
        return this.searchTypeName(this.scope.findInterfaceDefinition(interfaceName), name.split("~")[1]);
      }
    }

    const sup = def.getSuperClass();
    if (sup) {
      return this.searchTypeName(this.findSuperDefinition(sup), name);
    }

    return undefined;
  }

  // search in via super class, interfaces and aliases
  public searchConstantName(
    def: IClassDefinition | IInterfaceDefinition | undefined,
    name: string | undefined): ClassConstant | undefined {

    if (def === undefined || name === undefined) {
      return undefined;
    }

    const upper = name.toUpperCase();
    for (const a of def.getAttributes().getConstants()) {
      if (a.getName().toUpperCase() === upper) {
        return a;
      }
    }

    for (const a of def.getAliases()) {
      if (a.getName().toUpperCase() === upper) {
        const comp = a.getComponent();
        const res = this.searchConstantName(this.scope.findObjectDefinition(comp.split("~")[0]), comp.split("~")[1]);
        if (res) {
          return res;
        }
      }
    }

    if (name.includes("~")) {
      const interfaceName = upper.split("~")[0];
      if (this.listInterfacesRecursive(def).includes(interfaceName)) {
        return this.searchConstantName(this.scope.findInterfaceDefinition(interfaceName), name.split("~")[1]);
      }
    }

    const sup = def.getSuperClass();
    if (sup) {
      return this.searchConstantName(this.findSuperDefinition(sup), name);
    }

    return undefined;
  }

  /** also finds it via the name of an alias, "ALIASES a FOR lif~b", where b is an alias declared in lif */
  public searchAttributeOrConstant(
    def: IClassDefinition | IInterfaceDefinition | undefined,
    name: string | undefined): ClassAttribute | ClassConstant | undefined {

    return this.searchAttributeName(def, name) ?? this.searchConstantName(def, name);
  }

  // search in via super class, interfaces and aliases
  public searchMethodName(
    def: IClassDefinition | IInterfaceDefinition | undefined,
    name: string | undefined): {method: IMethodDefinition | undefined, def: IClassDefinition | IInterfaceDefinition | undefined} {

    if (def === undefined || name === undefined) {
      return {method: undefined, def: undefined};
    }

    const methodDefinition = this.findMethod(def, name);
    if (methodDefinition) {
      return {method: methodDefinition, def};
    }

    let interfaceName: string | undefined = undefined;
    if (name.includes("~")) {
      interfaceName = name.split("~")[0];
      if (interfaceName && this.findInterfaces(def).some(i => i.name.toUpperCase() === interfaceName?.toUpperCase()) === false) {
        return {method: undefined, def: undefined};
      }
    }

// todo, this is not completely correct? hmm, why? visibility?
    if (methodDefinition === undefined && interfaceName) {
      name = name.split("~")[1];
      const found = this.findMethodInInterface(interfaceName, name);
      if (found) {
        return found;
      }
    } else if (methodDefinition === undefined) {
      const found = this.findMethodViaAlias(name, def);
      if (found) {
        return found;
      }
    }

    const sup = def.getSuperClass();
    if (methodDefinition === undefined && sup) {
      return this.searchMethodName(this.findSuperDefinition(sup), name);
    }

    return {method: undefined, def: undefined};
  }

  public findMethod(def: IClassDefinition | IInterfaceDefinition, methodName: string): IMethodDefinition | undefined {
    const defs = def.getMethodDefinitions();
    if (defs === undefined) {
      return undefined;
    }

    const method = defs.getByName(methodName);
    if (method === undefined) {
      return undefined;
    }

    if (method.isRedefinition()) {
      return this.findMethodInSuper(def, methodName);
    }

    return method;
  }

  private findMethodInSuper(child: IClassDefinition | IInterfaceDefinition, methodName: string): IMethodDefinition | undefined {
    let sup = child.getSuperClass();
    while (sup !== undefined) {
      const cdef = this.findSuperDefinition(sup);
      const found = this.findMethod(cdef, methodName);
      if (found) {
        return found;
      }
      sup = cdef.getSuperClass();
    }
    return undefined;
  }

  private findSuperDefinition(name: string): IClassDefinition {
    const csup = this.scope.findClassDefinition(name);
    if (csup === undefined) {
      throw new Error("Super class \"" + name + "\" not found or contains errors");
    }
    return csup;
  }

  public fromSuperClassesAndInterfaces(child: IClassDefinition) {
    const implemented = this.fromSuperClasses(child);
    this.fromInterfaces(child, implemented);
  }

  // returns list of interfaces implemented
  private fromSuperClasses(child: IClassDefinition): string[] {
    let sup = child.getSuperClass();
    const ignore: string[] = [];

    while (sup !== undefined) {
      const cdef = this.findSuperDefinition(sup);
      for (const a of cdef.getAttributes().getAll()) {
        if (a.getVisibility() !== Visibility.Private) {
          this.scope.addIdentifier(a);
// todo, handle scope and instance vs static
        }
      }
      for (const c of cdef.getAttributes().getConstants()) {
        if (c.getVisibility() !== Visibility.Private) {
          this.scope.addIdentifier(c);
        }
      }
      for (const t of cdef.getTypeDefinitions().getAll()) {
        if (t.visibility !== Visibility.Private) {
          this.scope.addType(t.type);
        }
      }
      this.addAliasedAttributes(cdef, true);
      this.addAliasedTypes(cdef, true);
      ignore.push(...this.fromInterfaces(cdef, ignore));
      sup = cdef.getSuperClass();
    }

    return ignore;
  }

  /** returns list of interfaces implemented, recursive */
  public listInterfacesRecursive(definition: IInterfaceDefinition): string[] {
    const list: string[] = [];
    for (const i of definition.getImplementing()) {
      const upper = i.name.toUpperCase();
      list.push(upper);

      const def = this.scope.findInterfaceDefinition(upper);
      if (def) {
        list.push(...this.listInterfacesRecursive(def));
      }
    }

    return [...new Set(list)];
  }

  public fromInterfaces(definition: IInterfaceDefinition, skip?: string[]): string[] {
    const ignore: string[] = [];
    for (const i of definition.getImplementing()) {
      ignore.push(...this.fromInterfaceByName(i.name, ignore.concat(skip || [])));
    }
    return ignore;
  }

}
