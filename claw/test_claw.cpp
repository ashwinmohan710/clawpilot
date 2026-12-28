#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <initializer_list>

#include "claw.hpp"

using namespace claw;

#define CHECK(x) \
  if (!(x)) { std::printf("failed line %d: %s\n", __LINE__, #x); std::exit(1); }

static void run(Controller& c, Plant& p, double seconds) {
  for (int i = 0; i < seconds / 0.01; ++i) p.step(0.01, c.update(0.01, p.position));
}

int main() {
  {  // grips, holds with a small squeeze, releases only near the ground
    Controller c;
    Plant p;
    CHECK(c.grip());
    run(c, p, 2);
    CHECK(c.state() == State::Holding);
    CHECK(c.command() < p.object + 0.1);
    CHECK(!c.release(5.0));
    CHECK(c.release(0.5));
    run(c, p, 2);
    CHECK(c.state() == State::Open);
  }
  {  // speed and acceleration stay inside the limits
    Controller c;
    Plant p;
    p.object = 2;
    c.grip();
    double last = 0, speed = 0;
    for (int i = 0; i < 80; ++i) {
      p.step(0.01, c.update(0.01, p.position));
      const double v = (c.command() - last) / 0.01;
      CHECK(v <= 1.2 + 1e-6);
      if (c.command() < 0.95) CHECK(std::abs(v - speed) / 0.01 <= 4.0 + 1e-6);
      speed = v;
      last = c.command();
    }
  }
  {  // closing on nothing is a fault
    Controller c;
    Plant p;
    p.object = 2;
    c.grip();
    run(c, p, 2);
    CHECK(c.fault() == Fault::NothingGripped);
  }
  {  // a jam stops the servo and can be reset
    Controller c;
    Plant p;
    p.jammed = true;
    c.grip();
    run(c, p, 2);
    CHECK(c.fault() == Fault::Jam);
    CHECK(c.command() == p.position);
    p.jammed = false;
    c.reset();
    run(c, p, 2);
    CHECK(c.state() == State::Open);
  }
  {  // payload slipping out while carried is noticed
    Controller c;
    Plant p;
    c.grip();
    run(c, p, 2);
    p.object = 2;
    run(c, p, 1);
    CHECK(c.fault() == Fault::PayloadLost);
  }
  for (double speed : {0.3, 1.2, 4.0}) {  // fast moves lag their command without being a jam
    Limits limits;
    limits.max_speed = speed;
    limits.max_accel = 30;
    Controller c(limits);
    Plant p;
    c.grip();
    run(c, p, 4);
    CHECK(c.state() == State::Holding);
    CHECK(c.release(0.2));
    run(c, p, 4);
    CHECK(c.state() == State::Open);
  }
  std::puts("claw tests passed");
}
