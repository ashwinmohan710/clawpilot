#include "claw.hpp"

#include <algorithm>
#include <cmath>

namespace claw {

bool Controller::grip() {
  if (state_ != State::Open && state_ != State::Opening) return false;
  state_ = State::Closing;
  target_ = 1.0;
  blocked_ = 0;
  return true;
}

bool Controller::release(double altitude) {
  if (state_ != State::Holding || altitude > limits_.release_ceiling) return false;
  state_ = State::Opening;
  target_ = 0.0;
  blocked_ = 0;
  return true;
}

void Controller::reset() {
  if (state_ != State::Fault) return;
  state_ = State::Opening;
  fault_ = Fault::None;
  target_ = 0.0;
  blocked_ = 0;
}

void Controller::fail(Fault fault, double measured) {
  state_ = State::Fault;
  fault_ = fault;
  target_ = command_ = measured;  // stop driving into whatever is in the way
  speed_ = 0;
}

double Controller::update(double dt, double measured) {
  if (dt <= 0 || state_ == State::Fault) return command_;

  // Acceleration-limited approach: never faster than what can still stop at the target.
  const double distance = target_ - command_;
  const double stopping = std::sqrt(2 * limits_.max_accel * std::abs(distance));
  const double wanted = std::copysign(std::min(limits_.max_speed, stopping), distance);
  speed_ += std::clamp(wanted - speed_, -limits_.max_accel * dt, limits_.max_accel * dt);
  const double next = command_ + speed_ * dt;
  if ((target_ - next) * distance <= 0) {
    command_ = target_;
    speed_ = 0;
  } else {
    command_ = next;
  }

  // A fast move lags its command too, so being behind only counts once the jaws have stopped.
  const bool still = std::abs(measured - last_) / dt < limits_.stall_speed;
  const bool blocked = still && std::abs(command_ - measured) > limits_.stall_error;
  last_ = measured;
  blocked_ = blocked ? blocked_ + dt : 0;

  if (state_ == State::Closing) {
    if (blocked_ >= limits_.stall_time) {
      if (measured < 0.15) {
        fail(Fault::Jam, measured);
      } else {
        contact_ = measured;
        state_ = State::Holding;
        target_ = command_ = std::min(1.0, contact_ + limits_.squeeze);
        speed_ = 0;
        blocked_ = 0;
      }
    } else if (command_ >= 1.0 && measured > 0.97) {
      fail(Fault::NothingGripped, measured);
    }
  } else if (state_ == State::Holding) {
    if (measured > contact_ + limits_.squeeze / 2) fail(Fault::PayloadLost, measured);
  } else if (state_ == State::Opening) {
    if (blocked_ >= limits_.stall_time) {
      fail(Fault::Jam, measured);
    } else if (command_ <= 0.0 && measured < 0.02) {
      state_ = State::Open;
    }
  }
  return command_;
}

double Plant::step(double dt, double command) {
  if (jammed) return position;
  const double goal = std::min(std::max(command, 0.0), std::min(object, 1.0));
  position += (goal - position) * std::min(1.0, dt / 0.04);  // servo lag
  return position;
}

const char* name(State state) {
  constexpr const char* names[] = {"OPEN", "CLOSING", "HOLDING", "OPENING", "FAULT"};
  return names[static_cast<int>(state)];
}

const char* name(Fault fault) {
  constexpr const char* names[] = {"", "Servo jammed", "Nothing gripped", "Payload lost"};
  return names[static_cast<int>(fault)];
}

}  // namespace claw
