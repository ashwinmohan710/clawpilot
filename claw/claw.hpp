// Gripper controller for a payload claw driven by one position-feedback servo.
// Position runs from 0 (jaws open) to 1 (fully closed). No allocation, no I/O, no clock of its own,
// so the same code can run on a microcontroller, inside a ROS 2 node or in a test.
#pragma once

namespace claw {

enum class State { Open, Closing, Holding, Opening, Fault };
enum class Fault { None, Jam, NothingGripped, PayloadLost };

struct Limits {
  double max_speed = 1.2;         // travel per second
  double max_accel = 4.0;         // travel per second squared
  double stall_error = 0.06;      // commanded minus measured that counts as blocked
  double stall_speed = 0.15;      // and the jaws must also be moving slower than this
  double stall_time = 0.15;       // seconds blocked before acting
  double squeeze = 0.03;          // extra travel held past first contact
  double release_ceiling = 1.0;   // metres above ground below which release is allowed
};

class Controller {
 public:
  explicit Controller(const Limits& limits = {}) : limits_(limits) {}

  bool grip();                     // false if not currently open
  bool release(double altitude);   // false if not holding, or too high to drop safely
  void reset();                    // leave Fault by opening the jaws
  // Advance by dt seconds with the measured jaw position, returns the servo command.
  double update(double dt, double measured);

  State state() const { return state_; }
  Fault fault() const { return fault_; }
  double command() const { return command_; }
  double target() const { return target_; }

 private:
  void fail(Fault fault, double measured);

  Limits limits_;
  State state_ = State::Open;
  Fault fault_ = Fault::None;
  double target_ = 0, command_ = 0, speed_ = 0, blocked_ = 0, contact_ = 0, last_ = 0;
};

// A stand-in for the servo and jaws, used where there is no hardware.
struct Plant {
  double position = 0;
  double object = 0.62;  // closed fraction at which the jaws touch the payload, 1 or more means none
  bool jammed = false;

  double step(double dt, double command);
};

const char* name(State state);
const char* name(Fault fault);

}  // namespace claw
