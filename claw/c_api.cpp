// Plain C entry points so Python can run the flight code unchanged.
#include "claw.hpp"

extern "C" {
struct Rig {
  claw::Controller controller;
  claw::Plant plant;
};
Rig* rig_new(double max_speed, double max_accel, double object) {
  claw::Limits limits;
  limits.max_speed = max_speed;
  limits.max_accel = max_accel;
  return new Rig{claw::Controller(limits), claw::Plant{0.0, object, false}};
}
void rig_free(Rig* r) { delete r; }
int rig_grip(Rig* r) { return r->controller.grip(); }
int rig_release(Rig* r, double altitude) { return r->controller.release(altitude); }
void rig_reset(Rig* r) { r->controller.reset(); }
void rig_jam(Rig* r, int jammed) { r->plant.jammed = jammed != 0; }
void rig_object(Rig* r, double object) { r->plant.object = object; }
void rig_step(Rig* r, double dt) { r->plant.step(dt, r->controller.update(dt, r->plant.position)); }
double rig_command(Rig* r) { return r->controller.command(); }
double rig_target(Rig* r) { return r->controller.target(); }
double rig_position(Rig* r) { return r->plant.position; }
const char* rig_state(Rig* r) { return claw::name(r->controller.state()); }
const char* rig_fault(Rig* r) { return claw::name(r->controller.fault()); }
}
